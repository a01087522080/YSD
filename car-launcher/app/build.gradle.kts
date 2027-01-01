plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "kr.ysd.carlauncher"
    compileSdk = 34
    defaultConfig {
        applicationId = "kr.ysd.carlauncher"
        minSdk = 29
        targetSdk = 33
        versionCode = 9
        versionName = "0.9-test"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
