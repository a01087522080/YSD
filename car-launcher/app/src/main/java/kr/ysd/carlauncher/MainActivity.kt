package kr.ysd.carlauncher

import android.Manifest
import android.app.Activity
import android.app.ActivityOptions
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * 홈 화면. 네이버지도를 열고 오른쪽 30%에 패널을 얹는다.
 * 맨 위까지 채우는 방식은 지도를 전체 화면으로 열어 왼쪽 70%만 보이게 하고,
 * 작은 창 방식은 지도를 왼쪽 70% 크기로 연다.
 */
class MainActivity : Activity() {

    private lateinit var mapArea: TextView
    private var openMapOnStart = true
    private var askedLocation = false
    private val openWithoutDock = Runnable {
        DockService.onConnected = null
        openMapInWindow()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        LauncherOverlay.init(this)
        mapArea = hint("눌러서 네이버지도 열기") { openMap() }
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
            val ratio = LauncherOverlay.MAP_RATIO
            addView(mapArea, LinearLayout.LayoutParams(0, MATCH, ratio))
            addView(permissionHint, LinearLayout.LayoutParams(0, MATCH, 1 - ratio))
        })
    }

    override fun onStart() {
        super.onStart()
        LauncherOverlay.setLauncherVisible(true)
        if (!openMapOnStart || !Settings.canDrawOverlays(this)) return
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
        LauncherOverlay.setLauncherVisible(false)
        super.onStop()
    }

    override fun onDestroy() {
        mapArea.removeCallbacks(openWithoutDock)
        super.onDestroy()
    }

    // 홈 버튼이나 하단 바의 지도 아이콘을 눌렀을 때
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        mapArea.post { openMap() }
    }

    private fun openMap() {
        mapArea.removeCallbacks(openWithoutDock)
        DockService.onConnected = null
        // 전체 화면 지도 위에서 패널을 언제 숨길지 알려면 접근성 서비스가 필요하다.
        if (!MapMode(this).fillTop || !DockService.isEnabled(this)) {
            openMapInWindow()
        } else if (DockService.isConnected) {
            LauncherOverlay.setMapWindow(null)
            start(Rect(), FULLSCREEN)
        } else {
            // 시동 직후에는 서비스가 늦게 켜진다.
            DockService.onConnected = { openMap() }
            mapArea.postDelayed(openWithoutDock, DOCK_WAIT_MS)
        }
    }

    private fun openMapInWindow() {
        val pos = IntArray(2).also { mapArea.getLocationOnScreen(it) }
        val bounds = Rect(pos[0], pos[1], pos[0] + mapArea.width, pos[1] + mapArea.height)
        LauncherOverlay.setMapWindow(bounds)
        start(bounds, FREEFORM)
    }

    private fun start(bounds: Rect, windowingMode: Int) {
        val intent = packageManager.getLaunchIntentForPackage(NAVER_MAP)
        if (intent == null) {
            toast("네이버지도가 설치되어 있지 않습니다")
            return
        }
        // 빈 영역은 전체 화면을 뜻한다.
        val options = ActivityOptions.makeBasic().setLaunchBounds(bounds)
        // 공개 API에는 창 모드 지정이 없어 시스템이 읽는 키를 직접 넣는다.
        val bundle = options.toBundle().apply {
            putInt("android.activity.windowingMode", windowingMode)
        }
        try {
            startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), bundle)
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
        const val MATCH = LinearLayout.LayoutParams.MATCH_PARENT
        const val FULLSCREEN = 1
        const val FREEFORM = 5
        const val DOCK_WAIT_MS = 10_000L
    }
}
