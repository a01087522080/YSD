package kr.ysd.carlauncher

import android.Manifest
import android.app.Activity
import android.app.ActivityOptions
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.WindowInsets
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * 홈 화면. 왼쪽 70%는 네이버지도, 오른쪽 30%는 패널이다.
 * Shizuku가 켜져 있으면 지도를 이 화면 안에 그리고, 아니면 작은 창으로 연다.
 */
class MainActivity : Activity(), SurfaceHolder.Callback {

    private lateinit var mapArea: FrameLayout
    private lateinit var mapSurface: SurfaceView
    private lateinit var panel: SidePanel
    private var openMapOnStart = true
    private var askedLocation = false
    private var visible = false
    private var embeddedMapOpened = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        panel = SidePanel(applicationContext)
        mapSurface = SurfaceView(this).apply {
            visibility = View.GONE
            holder.addCallback(this@MainActivity)
            setOnTouchListener { _, event -> MapHost.touch(event); true }
        }
        mapArea = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(hint("눌러서 네이버지도 열기") { openMap() })
            addView(mapSurface)
        }
        val permissionHint = hint("눌러서 '다른 앱 위에 표시' 켜기") {
            openSafely(
                Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:$packageName")
                )
            )
        }
        setContentView(LinearLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
            addView(mapArea, LinearLayout.LayoutParams(0, MATCH, MAP_RATIO))
            addView(permissionHint, LinearLayout.LayoutParams(0, MATCH, 1 - MAP_RATIO))
        })
        MapHost.onReadyChanged = ::onEmbeddingChanged
        MapHost.start(applicationContext)
        if (MapHost.isReady) onEmbeddingChanged()
    }

    // 작은 창 지도는 이 화면을 완전히 가리지 않으므로 지도가 떠 있는 동안 onStop은 불리지 않는다.
    // 다른 앱이 전체 화면을 덮을 때만 패널을 치운다.
    override fun onStart() {
        super.onStart()
        visible = true
        if (!Settings.canDrawOverlays(this)) return
        DockService.setLauncherVisible(true)
        showPanel()
        if (!openMapOnStart) return
        // 지도가 권한 창을 가리지 않도록 답을 받은 뒤에 지도를 연다.
        if (!askedLocation && !hasLocation()) {
            askedLocation = true
            requestPermissions(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ), 1
            )
            return
        }
        openMapOnStart = false
        mapArea.post { openMap() }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        openMapOnStart = false
        mapArea.post { openMap() }
    }

    private fun hasLocation() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    override fun onStop() {
        visible = false
        DockService.setLauncherVisible(false)
        panel.hide()
        super.onStop()
    }

    override fun onDestroy() {
        MapHost.onReadyChanged = null
        panel.hide()
        super.onDestroy()
    }

    // 홈 버튼을 다시 눌렀을 때
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        mapArea.post { openMap() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // 홈 화면은 닫히지 않고, 안에 있는 지도에 뒤로 가기를 전한다.
        MapHost.back()
    }

    private fun showPanel() {
        val width = (resources.displayMetrics.widthPixels * (1 - MAP_RATIO)).toInt()
        panel.show(width, MapHost.isReady)
    }

    private fun onEmbeddingChanged() {
        val embedded = MapHost.isReady
        embeddedMapOpened = false
        setStatusBarVisible(!embedded)
        mapSurface.visibility = if (embedded) View.VISIBLE else View.GONE
        if (!visible || !Settings.canDrawOverlays(this)) return
        panel.hide()
        showPanel()
        if (!embedded) mapArea.post { openMap() }
    }

    @Suppress("DEPRECATION")
    private fun setStatusBarVisible(show: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) {
            val controller = window.decorView.windowInsetsController ?: return
            if (show) controller.show(WindowInsets.Type.statusBars())
            else controller.hide(WindowInsets.Type.statusBars())
        } else {
            window.decorView.systemUiVisibility =
                if (show) 0 else View.SYSTEM_UI_FLAG_FULLSCREEN
        }
    }

    override fun surfaceCreated(holder: SurfaceHolder) = Unit

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        MapHost.show(holder.surface, width, height, resources.displayMetrics.densityDpi)
        if (!embeddedMapOpened) {
            embeddedMapOpened = true
            openMap()
        }
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) = MapHost.hide()

    private fun openMap() {
        val intent = packageManager.getLaunchIntentForPackage(NAVER_MAP)
        val component = intent?.component
        if (component == null) {
            toast("네이버지도가 설치되어 있지 않습니다")
            return
        }
        if (MapHost.isReady) {
            MapHost.open(component) { toast("지도를 열지 못했습니다: $it") }
        } else {
            openMapInWindow(intent)
        }
    }

    private fun openMapInWindow(intent: Intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val pos = IntArray(2).also { mapArea.getLocationOnScreen(it) }
        val bounds = Rect(pos[0], pos[1], pos[0] + mapArea.width, pos[1] + mapArea.height)
        val options = ActivityOptions.makeBasic().setLaunchBounds(bounds).toBundle()
        // 공개 API에는 창 모드 지정이 없어 시스템이 읽는 키를 직접 넣는다. 5 = 자유 형식 창.
        options.putInt("android.activity.windowingMode", 5)
        try {
            startActivity(intent, options)
        } catch (e: RuntimeException) {
            toast("지도를 열지 못했습니다: ${e.message}")
        }
    }

    private fun hint(message: String, onClick: () -> Unit) = TextView(this).apply {
        text = message
        textSize = 18f
        gravity = Gravity.CENTER
        setTextColor(Color.WHITE)
        setOnClickListener { onClick() }
    }

    private fun toast(message: String) =
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    private companion object {
        const val MAP_RATIO = 0.7f
        const val MATCH = LinearLayout.LayoutParams.MATCH_PARENT
    }
}
