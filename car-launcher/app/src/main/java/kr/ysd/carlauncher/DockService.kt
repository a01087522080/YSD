package kr.ysd.carlauncher

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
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

/**
 * 박스의 하단 바 위에 우리 앱 바를 덮는다.
 * 시스템 바보다 위에 그릴 수 있는 일반 앱 창은 접근성 창뿐이라 접근성 서비스를 쓴다.
 * 화면 내용이나 이벤트는 받지 않는다.
 */
class DockService : AccessibilityService() {

    private val windowManager by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
    private var root: View? = null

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
        val height = systemBarHeight()
        if (!launcherVisible || height <= 0) return
        val view = build(height)
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            height,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.OPAQUE
        ).apply {
            gravity = Gravity.BOTTOM or Gravity.START
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0
        }
        windowManager.addView(view, params)
        root = view
    }

    private fun hide() {
        root?.let { windowManager.removeView(it) }
        root = null
    }

    @Suppress("DEPRECATION")
    private fun systemBarHeight(): Int {
        val real = DisplayMetrics().also { windowManager.defaultDisplay.getRealMetrics(it) }
        val usable = DisplayMetrics().also { windowManager.defaultDisplay.getMetrics(it) }
        return real.heightPixels - usable.heightPixels
    }

    private fun build(height: Int): View {
        val store = DockApps(this)
        val apps = store.load().take(DockApps.MAX)
        return LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.BLACK)
            addView(
                slot(height, getDrawable(R.drawable.ic_apps), "전체 앱", true) {
                    openSafely(Intent(this@DockService, AppsActivity::class.java))
                }
            )
            apps.forEachIndexed { index, name ->
                val icon = packageManager.getApplicationIcon(name)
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
        val size = (height * 0.68f).toInt()
        val image = ImageView(this).apply {
            setImageDrawable(icon)
            if (circled) {
                val pad = size / 4
                setPadding(pad, pad, pad, pad)
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setStroke(2, Color.GRAY)
                }
            }
        }
        return FrameLayout(this).apply {
            contentDescription = description
            addView(image, FrameLayout.LayoutParams(size, size, Gravity.CENTER))
            layoutParams = LinearLayout.LayoutParams(0, height, 1f)
            setOnClickListener { onClick() }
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
