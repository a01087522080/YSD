package kr.ysd.carlauncher

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Build
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextClock
import android.widget.TextView

/**
 * 박스의 하단 바 위에 우리 앱 바를, 상태 표시줄 위에 날짜 줄을 덮는다.
 * 시스템 바보다 위에 그릴 수 있는 일반 앱 창은 접근성 창뿐이라 접근성 서비스를 쓴다.
 * 화면 내용이나 이벤트는 받지 않는다.
 */
class DockService : AccessibilityService() {

    private val windowManager by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
    private var root: View? = null
    private var top: View? = null
    private var topRightView: TextView? = null

    override fun onServiceConnected() {
        instance = this
        update()
    }

    override fun onUnbind(intent: Intent?): Boolean {
        instance = null
        hide()
        return super.onUnbind(intent)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit
    override fun onInterrupt() = Unit

    private fun update() {
        hide()
        if (!launcherVisible) return
        val topHeight = statusBarHeight()
        if (topHeight > 0) {
            top = buildTop().also {
                windowManager.addView(
                    it,
                    barParams(topHeight, Gravity.TOP, WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE)
                )
            }
        }
        val height = systemBarHeight()
        if (height > 0) {
            root = build(height).also {
                windowManager.addView(it, barParams(height, Gravity.BOTTOM, 0))
            }
        }
    }

    private fun barParams(height: Int, edge: Int, extraFlags: Int) =
        WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            height,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            extraFlags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.OPAQUE
        ).apply {
            gravity = edge or Gravity.START
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0
        }

    private fun hide() {
        top?.let { windowManager.removeView(it) }
        top = null
        topRightView = null
        root?.let { windowManager.removeView(it) }
        root = null
    }

    private fun statusBarHeight(): Int {
        val id = resources.getIdentifier("status_bar_height", "dimen", "android")
        return if (id == 0) 0 else resources.getDimensionPixelSize(id)
    }

    private fun buildTop(): View {
        val date = TextClock(this).apply {
            format12Hour = "M월 d일 EEEE"
            format24Hour = "M월 d일 EEEE"
        }
        val right = TextView(this).apply {
            text = topRightText
            setTextColor(topRightColor)
        }
        topRightView = right
        date.setTextColor(Color.WHITE)
        return LinearLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            listOf(date to 0.7f, right to 0.3f).forEach { (view, weight) ->
                view.textSize = 14f
                view.gravity = Gravity.CENTER
                view.includeFontPadding = false
                addView(
                    view,
                    LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, weight)
                )
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun systemBarHeight(): Int {
        val real = DisplayMetrics().also { windowManager.defaultDisplay.getRealMetrics(it) }
        val usable = DisplayMetrics().also { windowManager.defaultDisplay.getMetrics(it) }
        return real.heightPixels - usable.heightPixels
    }

    private fun build(height: Int): View {
        val waveHeight = height / 5
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.BLACK)
            addView(
                WaveView(context),
                LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, waveHeight)
            )
            addView(buildIcons(height - waveHeight))
        }
    }

    private fun buildIcons(height: Int): View {
        val store = DockApps(this)
        val apps = store.load().take(DockApps.MAX)
        return LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(
                slot(height, getDrawable(R.drawable.ic_apps), "전체 앱", true) {
                    openSafely(Intent(this@DockService, AppsActivity::class.java))
                }
            )
            apps.forEachIndexed { index, name ->
                val icon = roundable(packageManager.getApplicationIcon(name), height)
                val view = slot(height, icon, name, false) { open(name) }
                view.setOnLongClickListener { pick(index); true }
                addView(view)
            }
            if (apps.size < DockApps.MAX) {
                addView(slot(height, getDrawable(R.drawable.ic_add), "앱 추가", true) {
                    pick(apps.size)
                })
            }
        }
    }

    private fun slot(
        height: Int,
        icon: Drawable?,
        description: String,
        circled: Boolean,
        onClick: () -> Unit
    ): View {
        val size = (height * ICON_RATIO).toInt()
        val image = ImageView(this).apply {
            setImageDrawable(icon)
            if (circled) {
                val pad = size / 4
                setPadding(pad, pad, pad, pad)
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setStroke(2, Color.GRAY)
                }
            } else {
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL }
                clipToOutline = true
            }
        }
        return FrameLayout(this).apply {
            contentDescription = description
            addView(image, FrameLayout.LayoutParams(size, size, Gravity.CENTER))
            layoutParams = LinearLayout.LayoutParams(0, height, 1f)
            setOnClickListener { onClick() }
        }
    }

    /** 적응형 아이콘은 시스템 모양을 벗겨 내야 동그랗게 자를 수 있다. */
    private fun roundable(icon: Drawable, height: Int): Drawable {
        if (icon !is AdaptiveIconDrawable) return icon
        val layers = listOfNotNull(icon.background, icon.foreground).toTypedArray()
        val outset = -(height * ICON_RATIO / 4).toInt()
        return LayerDrawable(layers).apply {
            layers.indices.forEach { setLayerInset(it, outset, outset, outset, outset) }
        }
    }

    private fun open(name: String) {
        // 지도는 전체 화면이 아니라 런처의 왼쪽 칸에 열어야 한다.
        if (name == NAVER_MAP) openSafely(Intent(this, MainActivity::class.java))
        else packageManager.getLaunchIntentForPackage(name)?.let { openSafely(it) }
    }

    private fun pick(slot: Int) = openSafely(
        Intent(this, AppsActivity::class.java).putExtra(AppsActivity.EXTRA_SLOT, slot)
    )

    companion object {
        private var instance: DockService? = null
        private var launcherVisible = false
        private var topRightText: CharSequence = ""
        private var topRightColor = Color.WHITE
        private const val ICON_RATIO = 0.8f

        fun setTopRight(text: CharSequence, color: Int) {
            topRightText = text
            topRightColor = color
            instance?.topRightView?.let {
                it.text = text
                it.setTextColor(color)
            }
        }

        fun setLauncherVisible(visible: Boolean) {
            launcherVisible = visible
            instance?.update()
        }

        fun isEnabled(context: Context): Boolean {
            val enabled = Settings.Secure.getString(
                context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()
            val self = ComponentName(context, DockService::class.java)
            return enabled.split(':').any { ComponentName.unflattenFromString(it) == self }
        }
    }
}
