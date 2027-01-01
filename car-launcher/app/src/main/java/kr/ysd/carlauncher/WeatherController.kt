package kr.ysd.carlauncher

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.roundToInt

data class Weather(
    val temperature: Int,
    val code: Int,
    val isDay: Boolean,
    val pm10: Double,
    val pm25: Double,
    val fetchedAt: Long
)

/** Open-Meteo에서 현재 위치의 날씨와 미세먼지 예측값을 30분마다 받아 온다. */
class WeatherController(
    private val context: Context,
    private val onChange: (Weather?) -> Unit,
    private val onPlace: (String) -> Unit
) {
    private val main = Handler(Looper.getMainLooper())
    private val refreshTask = Runnable { refresh() }
    private var running = false
    private var last: Weather? = null
    private var place = ""
    private val placeTask = Runnable { refreshPlace() }

    fun start() {
        running = true
        onChange(last)
        onPlace(place)
        refresh()
        refreshPlace()
    }

    fun stop() {
        running = false
        main.removeCallbacks(refreshTask)
        main.removeCallbacks(placeTask)
    }

    private fun refreshPlace() {
        main.removeCallbacks(placeTask)
        main.postDelayed(placeTask, PLACE_MS)
        val location = lastLocation() ?: return
        network.execute {
            val lines = try {
                @Suppress("DEPRECATION")
                Geocoder(context, Locale.KOREA)
                    .getFromLocation(location.latitude, location.longitude, 5)
                    .orEmpty().mapNotNull { it.getAddressLine(0) }
            } catch (e: Exception) {
                Log.w("CarLauncher", "place lookup failed", e)
                emptyList()
            }
            val name = shortPlace(lines) ?: return@execute
            main.post {
                place = name
                if (running) onPlace(name)
            }
        }
    }

    private fun refresh() {
        main.removeCallbacks(refreshTask)
        val age = System.currentTimeMillis() - (last?.fetchedAt ?: 0)
        if (age in 0 until REFRESH_MS) {
            main.postDelayed(refreshTask, REFRESH_MS - age)
            return
        }
        val location = lastLocation()
        if (location == null) {
            main.postDelayed(refreshTask, RETRY_MS)
            return
        }
        // 정확한 위치를 보내지 않도록 소수 둘째 자리(약 1km)까지만 쓴다.
        val place = String.format(
            Locale.US, "latitude=%.2f&longitude=%.2f", location.latitude, location.longitude
        )
        network.execute {
            val result = try {
                fetch(place)
            } catch (e: Exception) {
                Log.w("CarLauncher", "weather request failed", e)
                null
            }
            main.post {
                if (result != null) last = result
                if (running) {
                    onChange(last)
                    main.postDelayed(refreshTask, if (result != null) REFRESH_MS else RETRY_MS)
                }
            }
        }
    }

    private fun lastLocation(): Location? {
        val granted = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
        if (granted != PackageManager.PERMISSION_GRANTED) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        return manager.getProviders(true)
            .mapNotNull { manager.getLastKnownLocation(it) }
            .maxByOrNull { it.time }
    }

    private fun fetch(place: String): Weather {
        val weather = current(
            "https://api.open-meteo.com/v1/forecast?$place&current=temperature_2m,weather_code,is_day"
        )
        val air = current(
            "https://air-quality-api.open-meteo.com/v1/air-quality?$place&current=pm10,pm2_5"
        )
        return Weather(
            temperature = weather.getDouble("temperature_2m").roundToInt(),
            code = weather.getInt("weather_code"),
            isDay = weather.getInt("is_day") == 1,
            pm10 = air.getDouble("pm10"),
            pm25 = air.getDouble("pm2_5"),
            fetchedAt = System.currentTimeMillis()
        )
    }

    private fun current(url: String): JSONObject {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 10_000
        connection.readTimeout = 10_000
        try {
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            return JSONObject(body).getJSONObject("current")
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val REFRESH_MS = 30 * 60 * 1000L
        const val PLACE_MS = 2 * 60 * 1000L
        const val RETRY_MS = 60 * 1000L
        val network = Executors.newSingleThreadExecutor()
    }
}

/** 주소 여러 줄에서 "함평군 대동면"처럼 읍면동까지의 짧은 이름을 고른다. */
fun shortPlace(lines: List<String>): String? {
    val area = Regex("[가-힣][가-힣0-9]*(시|군|구|읍|면|동)")
    val names = lines.map { line -> line.split(' ').filter { area.matches(it) } }
        .filter { it.isNotEmpty() }
    val best = names.firstOrNull { it.last().last() in "읍면동" } ?: names.firstOrNull()
    return best?.takeLast(2)?.joinToString(" ")
}

/** WMO 날씨 코드를 짧은 한글로 바꾼다. */
fun describe(code: Int, isDay: Boolean): String = when (code) {
    0 -> if (isDay) "☀ 맑음" else "🌙 맑음"
    1, 2 -> "⛅ 구름 조금"
    3 -> "☁ 흐림"
    45, 48 -> "🌫 안개"
    in 51..57 -> "🌧 이슬비"
    in 61..67 -> "🌧 비"
    in 71..77, 85, 86 -> "🌨 눈"
    in 80..82 -> "🌧 소나기"
    in 95..99 -> "⛈ 뇌우"
    else -> ""
}

/** 국내 예보 등급(0 좋음 ~ 3 매우 나쁨). PM10과 PM2.5 중 나쁜 쪽을 따른다. */
fun dustGrade(pm10: Double, pm25: Double): Int {
    fun grade(value: Int, good: Int, normal: Int, bad: Int) = when {
        value <= good -> 0
        value <= normal -> 1
        value <= bad -> 2
        else -> 3
    }
    return maxOf(
        grade(pm10.roundToInt(), 30, 80, 150),
        grade(pm25.roundToInt(), 15, 35, 75)
    )
}
