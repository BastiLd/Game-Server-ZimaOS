package net.eichenhain.vaultlog.api;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sun.net.httpserver.HttpServer;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.Channel;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import io.netty.channel.ChannelInitializer;
import io.netty.channel.nio.NioEventLoopGroup;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Ein Port für Spiel und Browser: Das Spiel ist hier ein Echo, der Webserver gibt den Text zurück. (Opus 5.6) */
class GamePortTest {

    private final NioEventLoopGroup group = new NioEventLoopGroup(2);
    private final AtomicReference<String> guest = new AtomicReference<>();
    private HttpServer web;
    private GamePort door;
    private int port;

    @BeforeEach
    void open() throws Exception {
        InetAddress here = InetAddress.getLoopbackAddress();
        web = HttpServer.create(new InetSocketAddress(here, 0), 0);
        door = new GamePort(web.getAddress());
        web.createContext("/", exchange -> {
            guest.set(door.guest(exchange.getRemoteAddress().getPort()));
            byte[] body = exchange.getRequestMethod().equals("POST")
                    ? exchange.getRequestBody().readAllBytes() : big();
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        web.start();
        Channel game = new ServerBootstrap().group(group).channel(NioServerSocketChannel.class)
                .childHandler(new ChannelInitializer<>() {
                    @Override
                    protected void initChannel(Channel channel) {
                        channel.pipeline().addLast(new ChannelInboundHandlerAdapter() {
                            @Override
                            public void channelRead(ChannelHandlerContext context, Object message) {
                                context.writeAndFlush(message);
                            }
                        });
                        door.attach(channel);
                    }
                }).bind(here, 0).sync().channel();
        port = ((InetSocketAddress) game.localAddress()).getPort();
    }

    @AfterEach
    void close() {
        web.stop(0);
        group.shutdownGracefully();
    }

    private static byte[] big() {
        byte[] body = new byte[3_000_000];
        for (int i = 0; i < body.length; i++) {
            body[i] = (byte) (i * 31 >> 3);
        }
        return body;
    }

    private HttpRequest.Builder ask() {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/x"));
    }

    @Test
    void browsersReachTheWebServer() throws Exception {
        try (HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            assertArrayEquals(big(), client.send(ask().build(), HttpResponse.BodyHandlers.ofByteArray()).body());
            assertEquals("127.0.0.1", guest.get());
            String text = "Grüße ".repeat(20_000);
            for (int i = 0; i < 20; i++) {
                assertEquals(text, client.send(ask().POST(HttpRequest.BodyPublishers.ofString(text)).build(),
                        HttpResponse.BodyHandlers.ofString()).body());
            }
        }
        assertNull(door.guest(1));
    }

    @Test
    void theGameIsLeftAlone() throws IOException {
        try (Socket socket = new Socket(InetAddress.getLoopbackAddress(), port)) {
            socket.setSoTimeout(5_000);
            // Länge 71 ist auch das Zeichen "G", danach kommt bei Minecraft aber die Paketnummer 0.
            byte[] hello = new byte[72];
            hello[0] = 71;
            socket.getOutputStream().write(hello);
            assertArrayEquals(hello, socket.getInputStream().readNBytes(hello.length));
            byte[] later = "GET / HTTP/1.1\r\n\r\n".getBytes();
            socket.getOutputStream().write(later);
            assertArrayEquals(later, socket.getInputStream().readNBytes(later.length));
        }
    }

    @Test
    void oneCharacterAtATimeIsEnough() throws Exception {
        for (byte[] text : Arrays.asList(new byte[] {16, 0, 5}, "GET /x HTTP/1.0\r\n\r\n".getBytes())) {
            try (Socket socket = new Socket(InetAddress.getLoopbackAddress(), port)) {
                socket.setSoTimeout(5_000);
                socket.setTcpNoDelay(true);
                for (byte one : text) {
                    socket.getOutputStream().write(one);
                    Thread.sleep(5);
                }
                byte[] answer = socket.getInputStream().readNBytes(3);
                assertArrayEquals(text[0] == 16 ? text : "HTT".getBytes(), answer);
            }
        }
    }

    @Test
    void withoutWebServerTheBrowserIsTurnedAway() throws IOException {
        web.stop(0);
        try (Socket socket = new Socket(InetAddress.getLoopbackAddress(), port)) {
            socket.setSoTimeout(10_000);
            socket.getOutputStream().write("GET / HTTP/1.1\r\n\r\n".getBytes());
            assertEquals(-1, socket.getInputStream().read());
        }
    }

    @Test
    void tellsThemApart() {
        assertTrue(GamePort.browser('G', 'E'));
        assertTrue(GamePort.browser('P', 'O'));
        assertFalse(GamePort.browser('P', 'R'), "PROXY-Protokoll");
        assertFalse(GamePort.browser(0xFE, 0x01), "alter Server-Ping");
        assertFalse(GamePort.browser(16, 0));
    }
}
