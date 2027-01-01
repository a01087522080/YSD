package kr.ysd.carlauncher

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.content.res.ColorStateList
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextClock
import android.widget.TextView
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * 오른쪽 시계·음악 패널.
 * 화면 안의 일반 버튼을 누르면 홈 화면이 지도 창 앞으로 나올 수 있어, 포커스를 받지 않는 별도 창으로 띄운다.
 */
class SidePanel(val context: Context) {

    private var windowManager: WindowManager? = null
    private val music = MusicController(context, ::render)
    private val weather = WeatherController(context, ::renderWeather) { placeText.text = it }
    private var root: View? = null
    private val main = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            val value = music.progress()
            progress.visibility = if (value == null) View.INVISIBLE else View.VISIBLE
            progress.progress = ((value ?: 0f) * PROGRESS_MAX).toInt()
            main.postDelayed(this, 1000)
        }
    }

    private lateinit var weatherText: TextView
    private lateinit var placeText: TextView
    private lateinit var dustText: TextView
    private lateinit var art: ImageView
    private lateinit var title: TextView
    private lateinit var artist: TextView
    private lateinit var progress: ProgressBar
    private lateinit var playPause: ImageButton

    fun show(width: Int) {
        if (root != null) return
        // 접근성 창은 상태 표시줄보다 위에 그려져 LTE 표시까지 덮는다.
        val aboveStatusBar = DockService.overlayWindows
        val manager = aboveStatusBar
            ?: context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val view = build(aboveStatusBar != null)
        val params = WindowManager.LayoutParams(
            width,
            // 접근성 창은 하단 바 뒤까지 늘어나므로 쓸 수 있는 높이로 정해 준다.
            context.resources.displayMetrics.heightPixels,
            if (aboveStatusBar != null) WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
            else WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.OPAQUE
        ).apply {
            gravity = Gravity.END or Gravity.TOP
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = WindowInsets.Type.navigationBars()
        }
        manager.addView(view, params)
        windowManager = manager
        root = view
        music.start()
        weather.start()
        main.post(tick)
    }

    fun hide() {
        val view = root ?: return
        main.removeCallbacks(tick)
        music.stop()
        weather.stop()
        windowManager?.removeView(view)
        root = null
    }

    private fun render(state: MusicState) {
        if (!state.allowed) {
            title.text = "음악 표시 켜기"
            artist.text = "눌러서 알림 접근 허용"
        } else {
            title.text = state.title ?: "재생 중인 음악 없음"
            artist.text = listOfNotNull(state.artist, state.app).joinToString(" · ")
        }
        if (state.art != null) art.setImageBitmap(state.art)
        else art.setImageResource(R.drawable.ic_music)
        playPause.setImageResource(
            if (state.playing) R.drawable.ic_pause
            else R.drawable.ic_play
        )
    }

    private fun renderWeather(state: Weather?) {
        if (state == null) {
            weatherText.text = "날씨 확인 중"
            dustText.text = ""
            return
        }
        weatherText.text = "${state.temperature}° ${describe(state.code, state.isDay)}"
        val grade = dustGrade(state.pm10, state.pm25)
        val stale = System.currentTimeMillis() - state.fetchedAt > STALE_MS
        val time = SimpleDateFormat("H:mm", Locale.KOREA).format(Date(state.fetchedAt))
        dustText.text = "미세먼지 ${DUST_NAMES[grade]}" + if (stale) " ($time)" else ""
        dustText.setTextColor(DUST_COLORS[grade])
    }

    /** 시계, 날씨, 곡 정보, 조작 버튼 네 묶음을 같은 간격으로 놓는다. */
    private fun build(aboveStatusBar: Boolean): View = LinearLayout(context).apply {
        val needsDock = !DockService.isEnabled(context)
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_HORIZONTAL
        setBackgroundColor(Color.BLACK)
        // 일반 창이면 맨 위에 시스템 상태 표시가 겹쳐 나온다.
        setPadding(dp(8), dp(if (aboveStatusBar) 14 else 30), dp(8), dp(12))

        addView(clock("a", 14f))
        addView(clock("h:mm", 58f).apply {
            typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
            includeFontPadding = false
            setOnLongClickListener { switchMapMode(); true }
        })
        addView(clock("M월 d일 EEEE", 15f), rowParams(4))
        addSpace()

        weatherText = label(20f)
        placeText = label(14f).apply { setTextColor(Color.LTGRAY) }
        dustText = label(14f)
        addView(weatherText)
        addView(placeText, rowParams(4))
        addView(dustText, rowParams(4))
        addSpace()

        art = ImageView(context).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = GradientDrawable().apply {
                setColor(Color.rgb(60, 52, 137))
                cornerRadius = dp(10).toFloat()
            }
            clipToOutline = true
            contentDescription = "음악 앱 열기"
            setOnClickListener { music.openApp() }
        }
        val artSize = dp(if (needsDock) 110 else 172)
        addView(art, LinearLayout.LayoutParams(artSize, artSize))
        title = label(17f).apply { setOnClickListener { music.openApp() } }
        artist = label(13f).apply { setTextColor(Color.LTGRAY) }
        addView(title, rowParams(10))
        addView(artist, rowParams(4))
        addSpace()

        progress = ProgressBar(context, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = PROGRESS_MAX
            progressTintList = ColorStateList.valueOf(Color.WHITE)
            progressBackgroundTintList = ColorStateList.valueOf(Color.GRAY)
        }
        addView(progress, LinearLayout.LayoutParams(dp(172), dp(6)))
        playPause = mediaButton(R.drawable.ic_play, "재생 또는 정지") {
            music.playPause()
        }.apply {
            setPadding(dp(18), dp(18), dp(18), dp(18))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setStroke(dp(2), Color.WHITE)
            }
        }
        addView(LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(
                mediaButton(R.drawable.ic_previous, "이전 곡") { music.previous() },
                buttonParams()
            )
            addView(playPause, LinearLayout.LayoutParams(dp(68), dp(68)))
            addView(
                mediaButton(R.drawable.ic_next, "다음 곡") { music.next() },
                buttonParams()
            )
        }, rowParams(10))

        if (needsDock) {
            addView(wideButton("하단 바 바꾸기", 42) {
                context.openSafely(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }, rowParams(6))
            addView(wideButton("전체 앱", 48) {
                context.openSafely(Intent(context, AppsActivity::class.java))
            }, rowParams(6))
        }
    }

    private fun switchMapMode() {
        val mode = MapMode(context)
        mode.fillTop = !mode.fillTop
        val message = if (mode.fillTop) "지도를 맨 위까지 채웁니다" else "지도를 작은 창으로 엽니다"
        Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
        context.openSafely(Intent(context, MainActivity::class.java))
    }

    private fun LinearLayout.addSpace() =
        addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))

    private fun wideButton(name: String, heightDp: Int, onClick: () -> Unit) =
        label(16f).apply {
            text = name
            minHeight = dp(heightDp)
            background = GradientDrawable().apply {
                setColor(Color.rgb(44, 44, 44))
                cornerRadius = dp(12).toFloat()
            }
            setOnClickListener { onClick() }
        }

    private fun clock(pattern: String, size: Float) = TextClock(context).apply {
        format12Hour = pattern
        format24Hour = pattern
        textSize = size
        gravity = Gravity.CENTER
        setTextColor(Color.WHITE)
    }

    private fun label(size: Float) = TextView(context).apply {
        textSize = size
        gravity = Gravity.CENTER
        setTextColor(Color.WHITE)
        setSingleLine()
        ellipsize = TextUtils.TruncateAt.MARQUEE
        marqueeRepeatLimit = -1
        isSelected = true
    }

    private fun mediaButton(icon: Int, description: String, onClick: () -> Unit) =
        ImageButton(context).apply {
            setImageResource(icon)
            setBackgroundColor(Color.TRANSPARENT)
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding(dp(10), dp(14), dp(10), dp(14))
            contentDescription = description
            setOnClickListener { onClick() }
        }

    private fun buttonParams() = LinearLayout.LayoutParams(0, dp(72), 1f)

    private fun rowParams(top: Int) = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply { topMargin = dp(top) }

    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).toInt()

    private companion object {
        const val PROGRESS_MAX = 1000
        const val STALE_MS = 60 * 60 * 1000L
        val DUST_NAMES = listOf("좋음", "보통", "나쁨", "매우 나쁨")
        val DUST_COLORS = listOf(
            Color.rgb(133, 183, 235),
            Color.rgb(151, 196, 89),
            Color.rgb(239, 159, 39),
            Color.rgb(240, 149, 149)
        )
    }
}
