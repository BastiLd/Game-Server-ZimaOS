"""
Fake 'docker' package for local development of the CraftControl panel.

It simulates just enough of docker-py for backend/main.py: containers with
labels, status, stats, logs, exec_run (mapped onto a temp folder) and
put/get_archive. Nothing here talks to a real Docker daemon.

Usage:  PYTHONPATH=dev/fakedocker uvicorn backend.main:app
"""
from __future__ import annotations

import io
import os
import random
import shutil
import subprocess
import tarfile
import time
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Dict, List, Optional

from . import errors
from .errors import APIError, NotFound

ROOT = Path(os.getenv("FAKEDOCKER_ROOT", "/tmp/fakedocker"))

_PLAYERS = ["Tannenzapfen", "LavaLisa", "Nebelwolf"]

_BOOT_LOG = """[init] Running as uid=1000 gid=1000 with /data as 'drwxrwxr-x 9 1000 1000 4096'
[init] Resolving type given {type}
[init] Starting the Minecraft server...
[12:00:01 INFO]: Starting minecraft server version {version}
[12:00:01 INFO]: Loading properties
[12:00:02 INFO]: Default game type: SURVIVAL
[12:00:02 INFO]: Preparing level "world"
[12:00:05 INFO]: Preparing start region for dimension minecraft:overworld
[12:00:07 INFO]: Time elapsed: 2143 ms
[12:00:07 INFO]: Done (6.412s)! For help, type "help"
[12:00:07 INFO]: RCON running on 0.0.0.0:25575
[12:03:14 INFO]: Tannenzapfen joined the game
[12:04:40 INFO]: <Tannenzapfen> hallo zusammen
[12:05:02 WARN]: Can't keep up! Is the server overloaded? Running 2100ms or 42 ticks behind
[12:06:31 INFO]: LavaLisa joined the game
"""


def fake_jar(version_id: str) -> bytes:
    return (f"FAKEJAR:{version_id}\n".encode()) * 4000


class Container:
    def __init__(self, name: str, image: str, labels: Dict[str, str], env: Dict[str, str],
                 ports: Dict[str, int], running: bool = True):
        self.name = name
        self.id = ("%032x" % random.getrandbits(128)) * 2
        self.short_id = self.id[:12]
        self.image = image
        self.labels = dict(labels)
        self.env = dict(env)
        self.ports = dict(ports)
        self.status = "running" if running else "exited"
        self.started_at = datetime.now(timezone.utc)
        self.data = ROOT / name / "data"
        self.data.mkdir(parents=True, exist_ok=True)
        self._cpu_total = 10 ** 9
        self._sys_total = 10 ** 11
        self._seed_files()

    # -- helpers -----------------------------------------------------------
    def _seed_files(self) -> None:
        props = self.data / "server.properties"
        if not props.exists():
            props.write_text(
                "#Minecraft server properties\nmax-players=20\ngamemode=survival\ndifficulty=easy\n"
                "white-list=false\nonline-mode=true\npvp=true\nenable-command-block=false\n"
                "allow-flight=false\nspawn-monsters=true\nallow-nether=true\nforce-gamemode=false\n"
                "spawn-protection=16\nmotd=A Minecraft Server\nresource-pack=\n", encoding="utf-8")
        for name in ("whitelist.json", "ops.json", "banned-players.json", "banned-ips.json"):
            f = self.data / name
            if not f.exists():
                f.write_text("[]\n", encoding="utf-8")

    def _map(self, arg: str) -> str:
        if arg == "/data" or arg.startswith("/data/"):
            return str(self.data) + arg[len("/data"):]
        return arg.replace(" /data/", f" {self.data}/").replace("'/data/", f"'{self.data}/")

    @property
    def attrs(self) -> Dict[str, Any]:
        binds = {k: [{"HostIp": "0.0.0.0", "HostPort": str(v)}] for k, v in self.ports.items()}
        return {
            "State": {"StartedAt": self.started_at.strftime("%Y-%m-%dT%H:%M:%S.%f000Z"), "Health": {"Status": "healthy"}},
            "HostConfig": {"PortBindings": binds},
            "NetworkSettings": {"Ports": binds if self.status == "running" else {}},
            "Config": {"Env": [f"{k}={v}" for k, v in self.env.items()], "Labels": self.labels},
            "Mounts": [{"Type": "volume", "Name": self.data.parent.name + "-data", "Destination": "/data"}],
        }

    # -- lifecycle ---------------------------------------------------------
    def reload(self) -> None:
        pass

    def start(self) -> None:
        self.status = "running"
        self.started_at = datetime.now(timezone.utc)

    def stop(self, timeout: int = 10) -> None:
        self.status = "exited"

    def restart(self, timeout: int = 10) -> None:
        self.start()

    def rename(self, name: str) -> None:
        # Der Datenordner bleibt, wie bei einem benannten Volume.
        _CLIENT.containers._items.pop(self.name, None)
        self.name = name
        _CLIENT.containers._items[name] = self

    def remove(self, force: bool = False, v: bool = False) -> None:
        _CLIENT.containers._items.pop(self.name, None)
        if v:
            shutil.rmtree(ROOT / self.name, ignore_errors=True)

    # -- data --------------------------------------------------------------
    def stats(self, stream: bool = False) -> Dict[str, Any]:
        load = 0.18 + 0.12 * random.random()
        ram_gb = float(self.labels.get("craftcontrol.ram", "4") or 4)
        pre_cpu, pre_sys = self._cpu_total, self._sys_total
        self._sys_total += 4 * 10 ** 9
        self._cpu_total += int(4 * 10 ** 9 * load / 4)
        return {
            "cpu_stats": {"cpu_usage": {"total_usage": self._cpu_total}, "system_cpu_usage": self._sys_total, "online_cpus": 4},
            "precpu_stats": {"cpu_usage": {"total_usage": pre_cpu}, "system_cpu_usage": pre_sys},
            "memory_stats": {"usage": int(ram_gb * 0.55 * 1024 ** 3), "stats": {"cache": 50 * 1024 ** 2}},
            "networks": {"eth0": {"rx_bytes": 48_211_003, "tx_bytes": 151_880_412}},
            "blkio_stats": {"io_service_bytes_recursive": [{"op": "read", "value": 312_000_000}, {"op": "write", "value": 96_000_000}]},
            "pids_stats": {"current": 47},
        }

    def logs(self, tail: Any = "all", timestamps: bool = False) -> bytes:
        if "craftcontrol.tunnel_for" in self.labels:
            return b"playit agent starting\nAgentRegistered { account_id: 1 }\ntunnel running\n"
        text = _BOOT_LOG.format(type=self.env.get("TYPE", "VANILLA"), version=self.env.get("VERSION", "LATEST"))
        lines = text.splitlines()
        if isinstance(tail, int):
            lines = lines[-tail:]
        return ("\n".join(lines) + "\n").encode()

    def exec_run(self, cmd: Any, demux: bool = False, **_kw: Any) -> SimpleNamespace:
        if self.status != "running" and cmd and cmd[0] == "rcon-cli":
            return SimpleNamespace(exit_code=1, output=b"container not running")
        if isinstance(cmd, str):
            cmd = ["sh", "-c", cmd]
        if cmd[0] == "rcon-cli":
            command = " ".join(cmd[1:])
            if command.strip() == "list":
                out = f"There are {len(_PLAYERS)} of a max of 20 players online: {', '.join(_PLAYERS)}"
            else:
                out = f"(fake rcon) executed: {command}"
            return SimpleNamespace(exit_code=0, output=out.encode())
        mapped = [self._map(a) for a in cmd]
        try:
            res = subprocess.run(mapped, capture_output=True, timeout=10)
            return SimpleNamespace(exit_code=res.returncode, output=res.stdout + res.stderr)
        except Exception as exc:  # noqa: BLE001
            return SimpleNamespace(exit_code=1, output=str(exc).encode())

    def put_archive(self, path: str, data: bytes) -> bool:
        target = Path(self._map(path)) if path != "/" else ROOT / self.name
        target.mkdir(parents=True, exist_ok=True)
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:*") as tar:
            tar.extractall(target, filter="data")
        return True

    def get_archive(self, path: str):
        src = Path(self._map(path))
        if not src.exists():
            raise NotFound(f"Could not find the file {path}", "could not find the file")
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode="w") as tar:
            tar.add(src, arcname=src.name)
        return iter([buf.getvalue()]), {"name": src.name}


class _Containers:
    def __init__(self) -> None:
        self._items: Dict[str, Container] = {}

    def list(self, all: bool = False, filters: Optional[Dict[str, Any]] = None) -> List[Container]:  # noqa: A002
        items = list(self._items.values())
        if not all:
            items = [c for c in items if c.status == "running"]
        label = (filters or {}).get("label")
        if label:
            key, _, val = label.partition("=")
            items = [c for c in items if c.labels.get(key) == val] if val else [c for c in items if key in c.labels]
        return items

    def get(self, ident: str) -> Container:
        if ident in self._items:
            return self._items[ident]
        for c in self._items.values():
            if c.id.startswith(ident):
                return c
        raise NotFound(f"No such container: {ident}")

    def run(self, image: str = "", name: str = "", environment: Optional[Dict[str, str]] = None,
            labels: Optional[Dict[str, str]] = None, ports: Optional[Dict[str, int]] = None, **_kw: Any) -> Container:
        c = Container(name, image, labels or {}, environment or {}, ports or {})
        self._items[name] = c
        return c


    def create(self, **kw: Any) -> Container:
        c = self.run(**kw)
        c.status = "created"
        return c


class _Volumes:
    def get(self, name: str) -> Any:
        return SimpleNamespace(remove=lambda force=False: None)


class _Images:
    def pull(self, name: str) -> None:
        time.sleep(0.2)


class DockerClient:
    def __init__(self) -> None:
        self.containers = _Containers()
        self.volumes = _Volumes()
        self.images = _Images()

    def version(self) -> Dict[str, Any]:
        return {"Version": "fake-27.0", "ApiVersion": "1.46"}

    def ping(self) -> bool:
        return True


_CLIENT = DockerClient()


def _seed() -> None:
    def mk(slug: str, name: str, sw: str, typ: str, version: str, ram: int, port: int, running: bool) -> Container:
        c = Container(
            f"craftcontrol-{slug}", "itzg/minecraft-server:latest",
            {"craftcontrol.managed": "true", "craftcontrol.name": name, "craftcontrol.software": sw,
             "craftcontrol.version": version, "craftcontrol.ram": str(ram), "craftcontrol.optimizer": "false"},
            {"TYPE": typ, "VERSION": version, "MEMORY": f"{ram}G", "EULA": "TRUE"},
            {"25565/tcp": port}, running)
        _CLIENT.containers._items[c.name] = c
        return c

    survival = mk("survival", "Survival", "Paper", "PAPER", "1.21.4", 6, 25565, True)
    mods = mk("modded", "Modded", "Fabric", "FABRIC", "1.21.1", 8, 25566, True)
    mk("kreativ", "Kreativ", "Vanilla", "VANILLA", "1.21.4", 2, 25567, False)
    # Jar contents follow dev/fake_modrinth.py (FAKEJAR:<version id>) so the
    # hash lookup recognises them; "Eigenes-Plugin" is deliberately unknown.
    seeds = ((survival, "plugins", [("LuckPerms-Bukkit-5.4.140.jar", "luckperms-v1"),
                                    ("EssentialsX-2.20.1.jar", "essentialsx-v2"),
                                    ("Eigenes-Plugin-1.0.jar", None)]),
             (mods, "mods", [("fabric-api-0.115.0+1.21.1.jar", "fabric-api-v2"),
                             ("lithium-fabric-0.15.1+mc1.21.1.jar", "lithium-v2")]))
    for c, sub, jars in seeds:
        d = c.data / sub
        d.mkdir(exist_ok=True)
        for filename, version_id in jars:
            f = d / filename
            if not f.exists():
                f.write_bytes(fake_jar(version_id) if version_id else b"custom plugin " * 9000)


if os.getenv("FAKEDOCKER_SEED", "1") == "1":
    _seed()


def from_env(**_kw: Any) -> DockerClient:
    return _CLIENT
