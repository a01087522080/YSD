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

/** 홈 화면. 왼쪽 70%에 네이버지도를 작은 창으로 열고 오른쪽 30%에 패널을 얹는다. */
class MainActivity : Activity() {

    private lateinit var mapArea: TextView
    private lateinit var panel: SidePanel
    private var openMapOnStart = true
    private var askedLocation = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        panel = SidePanel(applicationContext)
        mapArea = TextView(this).apply {
            text = "눌러서 네이버지도 열기"
            textSize = 20f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.rgb(29, 36, 48))
            setOnClickListener { openMap() }
        }
        val permissionHint = TextView(this).apply {
            text = "눌러서 '다른 앱 위에 표시' 켜기"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setOnClickListener {
                openSafely(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:$packageName")
                    )
                )
            }
        }
        setContentView(LinearLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
            addView(mapArea, LinearLayout.LayoutParams(0, MATCH, MAP_RATIO))
            addView(permissionHint, LinearLayout.LayoutParams(0, MATCH, 1 - MAP_RATIO))
        })
    }

    // 지도 창은 이 화면을 완전히 가리지 않으므로 지도가 떠 있는 동안 onStop은 불리지 않는다.
    // 다른 앱이 전체 화면을 덮을 때만 패널을 치운다.
    override fun onStart() {
        super.onStart()
        if (!Settings.canDrawOverlays(this)) return
        DockService.setLauncherVisible(true)
        panel.show((resources.displayMetrics.widthPixels * (1 - MAP_RATIO)).toInt())
        if (!openMapOnStart) return
        // 지도가 권한 창을 가리지 않도록 답을 받은 뒤에 지도를 연다.
        if (!askedLocation && !hasLocation()) {
            askedLocation = true
            requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), 1)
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
        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    override fun onStop() {
        DockService.setLauncherVisible(false)
        panel.hide()
        super.onStop()
    }

    override fun onDestroy() {
        panel.hide()
        super.onDestroy()
    }

    // 홈 버튼을 다시 눌렀을 때
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        mapArea.post { openMap() }
    }

    private fun openMap() {
        val intent = packageManager.getLaunchIntentForPackage(NAVER_MAP)
        if (intent == null) {
            toast("네이버지도가 설치되어 있지 않습니다")
            return
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val pos = IntArray(2).also { mapArea.getLocationOnScreen(it) }
        // 위쪽 상태 표시줄 자리까지 지도를 넓힌다.
        val bounds = Rect(pos[0], 0, pos[0] + mapArea.width, pos[1] + mapArea.height)
        val options = ActivityOptions.makeBasic().setLaunchBounds(bounds).toBundle()
        // 공개 API에는 창 모드 지정이 없어 시스템이 읽는 키를 직접 넣는다. 5 = 자유 형식 창.
        options.putInt("android.activity.windowingMode", 5)
        try {
            startActivity(intent, options)
        } catch (e: RuntimeException) {
            toast("지도를 열지 못했습니다: ${e.message}")
        }
    }

    private fun toast(message: String) =
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    private companion object {
        const val MAP_RATIO = 0.7f
        const val MATCH = LinearLayout.LayoutParams.MATCH_PARENT
    }
}
