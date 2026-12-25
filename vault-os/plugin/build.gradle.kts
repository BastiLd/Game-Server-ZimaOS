// VaultLog plugin (PLAN 13.2). (Opus 5.5, tests and version stamp Opus 5.6)
// Paper API only for compiling: the server ships it, and it ships the SQLite driver too.

plugins {
    java
}

group = "net.eichenhain"
version = "0.4.0"

// Gradle 9.6 deprecates the "by project" delegate; read the properties explicitly. (Opus 5.5)
val paperVersion = providers.gradleProperty("paperVersion").get()
val javaVersion = providers.gradleProperty("javaVersion").get()

repositories {
    mavenCentral()
    maven("https://repo.papermc.io/repository/maven-public/") {
        name = "papermc"
    }
}

dependencies {
    compileOnly("io.papermc.paper:paper-api:$paperVersion")
    // Die Netzwerk-Bibliothek des Spiels, für den gemeinsamen Port (api/GamePort). (Opus 5.6)
    compileOnly("io.netty:netty-handler:4.1.118.Final")

    testImplementation("io.papermc.paper:paper-api:$paperVersion")
    testImplementation("io.netty:netty-handler:4.1.118.Final")
    testImplementation(platform("org.junit:junit-bom:5.11.4"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    testRuntimeOnly("org.xerial:sqlite-jdbc:3.49.1.0")
}

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(javaVersion.toInt()))
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.release.set(javaVersion.toInt())
    options.compilerArgs.add("-Xlint:deprecation")
}

// Die Oberfläche für den Browser, gebaut mit "npm run build:plugin" in vault-os/web. Fehlt der
// Ordner, entsteht trotzdem ein Jar, nur ohne Oberfläche; /vl web sagt das dann. (Opus 5.6)
val page = file("../web/out-plugin")

tasks.processResources {
    from(page) {
        into("web")
        exclude("**/*.txt")
    }
    val stamp = mapOf("version" to project.version.toString())
    inputs.properties(stamp)
    filesMatching("plugin.yml") { expand(stamp) }
}

tasks.test {
    useJUnitPlatform()
}

tasks.jar {
    archiveBaseName.set("VaultLog")
    val built = page.resolve("index.html")
    doLast {
        if (!built.exists()) logger.warn("VaultLog: Jar ohne Oberfläche, vorher in vault-os/web: npm run build:plugin")
    }
}
