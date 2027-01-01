package kr.ysd.carlauncher

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextClock
import android.widget.TextView

/**
 * 오른쪽 시계·음악 패널.
 * 화면 안의 일반 버튼을 누르면 홈 화면이 지도 창 앞으로 나올 수 있어, 포커스를 받지 않는 별도 창으로 띄운다.
 */
class SidePanel(private val context: Context) {

    private val windowManager =
        context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val music = MusicController(context, ::render)
    private var root: View? = null

    private lateinit var art: ImageView
    private lateinit var title: TextView
    private lateinit var artist: TextView
    private lateinit var playPause: ImageButton

    fun show(width: Int) {
        if (root != null) return
        val view = build()
        val params = WindowManager.LayoutParams(
            width,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.OPAQUE
        ).apply { gravity = Gravity.END or Gravity.TOP }
        windowManager.addView(view, params)
        root = view
        music.start()
    }

    fun hide() {
        val view = root ?: return
        music.stop()
        windowManager.removeView(view)
        root = null
    }

    private fun render(state: MusicState) {
        if (!state.allowed) {
            title.text = "음악 표시 켜기"
            artist.text = "눌러서 알림 접근 허용"
        } else {
            title.text = state.title ?: "재생 중인 음악 없음"
            artist.text = state.artist ?: ""
        }
        if (state.art != null) art.setImageBitmap(state.art)
        else art.setImageResource(R.drawable.ic_music)
        playPause.setImageResource(
            if (state.playing) android.R.drawable.ic_media_pause
            else android.R.drawable.ic_media_play
        )
    }

    private fun build(): View = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_HORIZONTAL
        setBackgroundColor(Color.BLACK)
        setPadding(dp(8), dp(32), dp(8), dp(10))

        addView(clock("a", 14f))
        addView(clock("h:mm", 46f))
        addView(clock("M월 d일 EEEE", 15f))
        addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))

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
        addView(art, LinearLayout.LayoutParams(dp(140), dp(140)))
        title = label(16f).apply { setOnClickListener { music.openApp() } }
        artist = label(13f).apply { setTextColor(Color.LTGRAY) }
        addView(title, rowParams(8))
        addView(artist, rowParams(2))

        playPause = mediaButton(android.R.drawable.ic_media_play, "재생 또는 정지") {
            music.playPause()
        }
        addView(LinearLayout(context).apply {
            addView(
                mediaButton(android.R.drawable.ic_media_previous, "이전 곡") { music.previous() },
                buttonParams()
            )
            addView(playPause, buttonParams())
            addView(
                mediaButton(android.R.drawable.ic_media_next, "다음 곡") { music.next() },
                buttonParams()
            )
        }, rowParams(8))
        addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))

        addView(label(17f).apply {
            text = "전체 앱"
            background = GradientDrawable().apply {
                setColor(Color.rgb(44, 44, 44))
                cornerRadius = dp(12).toFloat()
            }
            setOnClickListener { context.openSafely(Intent(context, AppsActivity::class.java)) }
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(60)))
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
            contentDescription = description
            setOnClickListener { onClick() }
        }

    private fun buttonParams() = LinearLayout.LayoutParams(0, dp(60), 1f)

    private fun rowParams(top: Int) = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply { topMargin = dp(top) }

    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).toInt()
}
