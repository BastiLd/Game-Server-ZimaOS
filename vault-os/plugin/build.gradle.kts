// VaultLog plugin skeleton (PLAN 13.2). (Opus 5.5)
// Paper API only for compiling: the server ships it. No other dependencies until the logic comes.

plugins {
    java
}

group = "net.eichenhain"
version = "0.1.0"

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
}

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(javaVersion.toInt()))
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.release.set(javaVersion.toInt())
}

tasks.jar {
    archiveBaseName.set("VaultLog")
}
