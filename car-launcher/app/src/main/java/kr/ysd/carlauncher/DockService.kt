package kr.ysd.carlauncher

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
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

/**
 * 박스의 하단 바 위에 우리 앱 바를 덮는다.
 * 시스템 바보다 위에 그릴 수 있는 일반 앱 창은 접근성 창뿐이라 접근성 서비스를 쓴다.
 * 어떤 앱이 앞에 왔는지만 받고 화면 내용은 읽지 않는다.
 */
class DockService : AccessibilityService() {

    private val windowManager by lazy { getSystemService(WINDOW_SERVICE) as WindowManager }
    private var root: View? = null
    private var statusCover: View? = null

    override fun onServiceConnected() {
        instance = this
        update()
        LauncherOverlay.rebuild()
        onConnected?.invoke()
    }

    override fun onUnbind(intent: Intent?): Boolean {
        hide()
        instance = null
        LauncherOverlay.setMapInFront(false)
        LauncherOverlay.rebuild()
        return super.onUnbind(intent)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val name = event?.packageName?.toString() ?: return
        val screen = event.className?.toString() ?: return
        // 키보드나 알림 같은 창은 무시하고 앱 화면이 바뀔 때만 반응한다.
        try {
            packageManager.getActivityInfo(ComponentName(name, screen), 0)
        } catch (e: PackageManager.NameNotFoundException) {
            return
        }
        LauncherOverlay.setMapInFront(name == NAVER_MAP)
    }

    override fun onInterrupt() = Unit

    private fun update() {
        hide()
        if (!shown) return
        statusCover = View(this).apply { setBackgroundColor(Color.BLACK) }.also {
            windowManager.addView(it, statusCoverParams())
        }
        val height = systemBarHeight()
        if (height > 0) {
            root = build(height).also {
                windowManager.addView(it, barParams(height))
            }
        }
    }

    /** 패널 위에 겹치는 LTE 표시를 가린다. */
    private fun statusCoverParams(): WindowManager.LayoutParams {
        val screen = resources.displayMetrics
        val width = (screen.widthPixels * (1 - LauncherOverlay.MAP_RATIO)).toInt()
        val height = (STATUS_COVER_DP * screen.density).toInt()
        return overlayParams(width, height, Gravity.TOP or Gravity.END).apply {
            flags = flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
        }
    }

    private fun barParams(height: Int) = overlayParams(
        WindowManager.LayoutParams.MATCH_PARENT, height, Gravity.BOTTOM or Gravity.START
    )

    private fun overlayParams(width: Int, height: Int, edge: Int) =
        WindowManager.LayoutParams(
            width,
            height,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.OPAQUE
        ).apply {
            gravity = edge
            if (Build.VERSION.SDK_INT >= 30) fitInsetsTypes = 0
        }

    private fun hide() {
        statusCover?.let { windowManager.removeView(it) }
        statusCover = null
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
        private var shown = false
        var onConnected: (() -> Unit)? = null
        val isConnected get() = instance != null
        private const val STATUS_COVER_DP = 28
        private const val ICON_RATIO = 0.68f

        fun setShown(visible: Boolean) {
            if (shown == visible) return
            shown = visible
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
