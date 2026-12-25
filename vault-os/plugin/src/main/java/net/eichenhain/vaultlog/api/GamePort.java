package net.eichenhain.vaultlog.api;

import io.netty.bootstrap.Bootstrap;
import io.netty.buffer.ByteBuf;
import io.netty.channel.Channel;
import io.netty.channel.ChannelFutureListener;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import io.netty.channel.ChannelOption;
import io.netty.handler.timeout.ReadTimeoutHandler;
import io.netty.util.ReferenceCountUtil;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.net.InetSocketAddress;
import java.net.SocketAddress;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import net.kyori.adventure.key.Key;

/**
 * Lässt Browser über den Port des Spiels herein. Viele Server haben nur diesen einen Port, in einem
 * Docker-Panel zum Beispiel oder bei einem Mietserver. (Opus 5.6)
 *
 * <p>Die ersten zwei Zeichen einer Verbindung verraten, wer da spricht: Ein Browser beginnt mit
 * {@code GET} oder {@code POST}, Minecraft mit der Länge eines Pakets und seiner Nummer 0. Browser
 * werden an den eigenen Webserver weitergereicht, alle anderen bleiben unberührt.
 */
final class GamePort {

    private static final Key KEY = Key.key("vaultlog", "web");
    private static final String NAME = "vaultlog-web";
    /** So viele Verbindungen von Browsern gleichzeitig; ein Browser öffnet höchstens sechs. */
    private static final int AT_ONCE = 96;
    /** Eine Verbindung, auf der so lange nichts ankommt, wird geschlossen. */
    private static final int SILENCE_SECONDS = 60;

    private final InetSocketAddress target;
    private final Map<Integer, String> guests = new ConcurrentHashMap<>();
    private final AtomicInteger open = new AtomicInteger();

    /** @param target Adresse des eigenen Webservers */
    GamePort(InetSocketAddress target) {
        this.target = target;
    }

    /**
     * Meldet sich beim Server an. Die Klassen dafür gehören zu Paper, aber nicht zur Paper-API, darum
     * der Umweg über ihre Namen.
     */
    void open() throws ReflectiveOperationException {
        Class<?> type = Class.forName("io.papermc.paper.network.ChannelInitializeListener");
        Object listener = Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, (self, method, given) ->
                switch (method.getName()) {
                    case "afterInitChannel" -> {
                        attach((Channel) given[0]);
                        yield null;
                    }
                    case "equals" -> self == given[0];
                    case "hashCode" -> System.identityHashCode(self);
                    default -> method.getReturnType() == String.class ? NAME : null;
                });
        call("addListener", new Class<?>[] {Key.class, type}, KEY, listener);
    }

    void close() {
        try {
            call("removeListener", new Class<?>[] {Key.class}, KEY);
        } catch (ReflectiveOperationException gone) {
            // Dann war auch nichts angemeldet.
        }
    }

    private static void call(String method, Class<?>[] types, Object... values) throws ReflectiveOperationException {
        try {
            Class.forName("io.papermc.paper.network.ChannelInitializeListenerHolder").getMethod(method, types)
                    .invoke(null, values);
        } catch (InvocationTargetException failed) {
            throw new ReflectiveOperationException(failed.getCause());
        }
    }

    /** Woher eine Anfrage wirklich kommt, die der Webserver vom eigenen Rechner bekommt; sonst {@code null}. */
    String guest(int port) {
        return guests.get(port);
    }

    void attach(Channel channel) {
        channel.pipeline().addFirst(NAME, new Doorman());
    }

    /** Ob so ein Browser beginnt: "GE" von GET oder "PO" von POST. */
    static boolean browser(int first, int second) {
        return first == 'G' && second == 'E' || first == 'P' && second == 'O';
    }

    /** Hört auf die ersten zwei Zeichen, geht danach aus dem Weg oder reicht alles weiter. */
    private final class Doorman extends ChannelInboundHandlerAdapter {

        private ByteBuf held;
        private boolean web;
        private Channel server;
        private int port;

        @Override
        public void channelRead(ChannelHandlerContext context, Object message) {
            if (!(message instanceof ByteBuf part)) {
                context.fireChannelRead(message);
                return;
            }
            if (server != null) {
                forward(context, part);
                return;
            }
            held = held == null ? part : join(context, held, part);
            if (web || held.readableBytes() < 2) {
                return;
            }
            int at = held.readerIndex();
            if (browser(held.getUnsignedByte(at), held.getUnsignedByte(at + 1))) {
                web = true;
                connect(context);
                return;
            }
            ByteBuf first = held;
            held = null;
            context.fireChannelRead(first);
            context.pipeline().remove(this);
        }

        private ByteBuf join(ChannelHandlerContext context, ByteBuf first, ByteBuf second) {
            ByteBuf both = context.alloc().buffer(first.readableBytes() + second.readableBytes());
            both.writeBytes(first).writeBytes(second);
            first.release();
            second.release();
            return both;
        }

        private void connect(ChannelHandlerContext context) {
            Channel browser = context.channel();
            if (open.incrementAndGet() > AT_ONCE) {
                context.close();
                return;
            }
            // Das Spiel hört auf dieser Verbindung nichts mehr und würde sie nach 30 Sekunden trennen.
            if (context.pipeline().get("timeout") != null) {
                context.pipeline().remove("timeout");
            }
            context.pipeline().addBefore(NAME, NAME + "-timeout", new ReadTimeoutHandler(SILENCE_SECONDS));
            browser.config().setAutoRead(false);
            new Bootstrap().group(browser.eventLoop()).channel(browser.getClass()).option(ChannelOption.AUTO_READ, false)
                    .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 5_000).handler(new Back(context)).connect(target)
                    .addListener((ChannelFutureListener) done -> {
                        if (!done.isSuccess() || !browser.isActive()) {
                            done.channel().close();
                            context.close();
                            return;
                        }
                        server = done.channel();
                        port = ((InetSocketAddress) server.localAddress()).getPort();
                        SocketAddress from = browser.remoteAddress();
                        guests.put(port, from instanceof InetSocketAddress known && known.getAddress() != null
                                ? known.getAddress().getHostAddress() : "");
                        ByteBuf first = held;
                        held = null;
                        forward(context, first);
                        server.read();
                    });
        }

        /** Liest erst weiter, wenn der Webserver das Stück genommen hat, damit sich nichts staut. */
        private void forward(ChannelHandlerContext context, ByteBuf part) {
            server.writeAndFlush(part).addListener((ChannelFutureListener) sent -> {
                if (sent.isSuccess()) {
                    context.read();
                } else {
                    context.close();
                }
            });
        }

        @Override
        public void channelInactive(ChannelHandlerContext context) {
            if (web) {
                open.decrementAndGet();
            }
            if (server != null) {
                guests.remove(port);
                server.close();
            }
            if (held != null) {
                held.release();
                held = null;
            }
            context.fireChannelInactive();
        }

        @Override
        public void exceptionCaught(ChannelHandlerContext context, Throwable cause) {
            if (web) {
                context.close();
            } else {
                context.fireExceptionCaught(cause);
            }
        }
    }

    /** Der Rückweg: Was der Webserver antwortet, geht an den Browser. */
    private static final class Back extends ChannelInboundHandlerAdapter {

        private final ChannelHandlerContext browser;

        Back(ChannelHandlerContext browser) {
            this.browser = browser;
        }

        @Override
        public void channelRead(ChannelHandlerContext context, Object message) {
            if (!browser.channel().isActive()) {
                ReferenceCountUtil.release(message);
                context.close();
                return;
            }
            browser.writeAndFlush(message).addListener((ChannelFutureListener) sent -> {
                if (sent.isSuccess()) {
                    context.read();
                } else {
                    context.close();
                }
            });
        }

        @Override
        public void channelInactive(ChannelHandlerContext context) {
            // Erst wenn der letzte Rest geschrieben ist.
            browser.writeAndFlush(io.netty.buffer.Unpooled.EMPTY_BUFFER).addListener(ChannelFutureListener.CLOSE);
        }

        @Override
        public void exceptionCaught(ChannelHandlerContext context, Throwable cause) {
            context.close();
        }
    }
}
