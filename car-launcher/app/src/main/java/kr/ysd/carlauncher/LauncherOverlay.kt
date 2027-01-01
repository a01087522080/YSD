package kr.ysd.carlauncher

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.provider.Settings

/** 런처나 지도가 앞에 있을 때만 오른쪽 패널과 하단 바를 보여 준다. */
object LauncherOverlay {
    const val MAP_RATIO = 0.7f
    private const val HIDE_DELAY_MS = 400L

    private val main = Handler(Looper.getMainLooper())
    private val hideTask = Runnable { setShown(false) }
    private var panel: SidePanel? = null
    private var launcherVisible = false
    private var mapInFront = false

    fun init(context: Context) {
        if (panel == null) panel = SidePanel(context.applicationContext)
    }

    fun setLauncherVisible(visible: Boolean) {
        launcherVisible = visible
        update()
    }

    fun setMapInFront(inFront: Boolean) {
        mapInFront = inFront
        update()
    }

    /** 접근성 서비스가 켜지거나 꺼지면 창을 그 서비스 기준으로 다시 만든다. */
    fun rebuild() {
        setShown(false)
        update()
    }

    /** 접근성 창은 서비스가 살아 있을 때 떼어 내야 한다. */
    fun beforeDisconnect() {
        mapInFront = false
        setShown(false)
    }

    private fun update() {
        main.removeCallbacks(hideTask)
        // 런처에서 지도로 넘어가는 짧은 사이에 깜박이지 않도록 늦게 숨긴다.
        if (launcherVisible || mapInFront) setShown(true)
        else main.postDelayed(hideTask, HIDE_DELAY_MS)
    }

    private fun setShown(shown: Boolean) {
        val side = panel ?: return
        if (shown && Settings.canDrawOverlays(side.context)) {
            val screen = side.context.resources.displayMetrics.widthPixels
            side.show((screen * (1 - MAP_RATIO)).toInt())
        } else {
            side.hide()
        }
        DockService.setShown(shown)
    }
}

/** 지도를 여는 방식. 기본은 지도 버튼이 모두 보이는 작은 창이다. */
class MapMode(context: Context) {
    private val prefs = context.getSharedPreferences("map", Context.MODE_PRIVATE)
    var fillTop: Boolean
        get() = prefs.getBoolean(KEY, false)
        set(value) = prefs.edit().putBoolean(KEY, value).apply()

    private companion object {
        // 0.7까지의 "fill_top" 저장값은 이어받지 않는다.
        const val KEY = "fill_top_choice"
    }
}
