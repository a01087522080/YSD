package kr.ysd.carlauncher

import android.app.Activity
import android.app.ActivityOptions
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextClock
import android.widget.TextView
import android.widget.Toast

/** 시험판: 네이버지도를 화면 왼쪽 70%에 띄울 수 있는지 확인한다. */
class MainActivity : Activity() {

    private lateinit var mapArea: LinearLayout
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        mapArea = column().apply {
            gravity = Gravity.CENTER
            setBackgroundColor(Color.rgb(29, 36, 48))
            addView(label("네이버지도 자리 (70%)", 20f))
            addView(button("① 작은 창으로 열기") { openMapInWindow() })
            addView(button("② 지도 위에 패널 덮기") { openMapWithPanel() })
        }

        status = label("", 13f)
        val side = column().apply {
            setPadding(dp(8), dp(12), dp(8), dp(12))
            addView(clock(this@MainActivity))
            addView(status)
            addView(button("개발자 옵션") {
                open(Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS))
            })
            addView(button("홈 앱 바꾸기") { open(Intent(Settings.ACTION_HOME_SETTINGS)) })
        }

        setContentView(LinearLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
            addView(mapArea, LinearLayout.LayoutParams(0, MATCH, 0.7f))
            addView(
                ScrollView(this@MainActivity).apply { addView(side) },
                LinearLayout.LayoutParams(0, MATCH, 0.3f)
            )
        })
    }

    override fun onResume() {
        super.onResume()
        SidePanel.hide()
        status.text = statusText()
    }

    private fun statusText(): String {
        val supported = packageManager
            .hasSystemFeature(PackageManager.FEATURE_FREEFORM_WINDOW_MANAGEMENT)
        val enabled = Settings.Global.getInt(contentResolver, "enable_freeform_support", 0) == 1
        val installed = packageManager.getLaunchIntentForPackage(NAVER_MAP) != null
        val metrics = resources.displayMetrics
        return """
            |작은 창 기본 지원: ${yesNo(supported)}
            |자유 형식 창 켜짐: ${yesNo(enabled)}
            |네이버지도 설치: ${yesNo(installed)}
            |안드로이드 ${Build.VERSION.RELEASE}
            |${metrics.widthPixels}×${metrics.heightPixels} / ${metrics.densityDpi}dpi
        """.trimMargin()
    }

    private fun openMapInWindow() {
        val intent = mapIntent() ?: return
        val pos = IntArray(2).also { mapArea.getLocationOnScreen(it) }
        val bounds = Rect(pos[0], pos[1], pos[0] + mapArea.width, pos[1] + mapArea.height)
        val options = ActivityOptions.makeBasic().setLaunchBounds(bounds).toBundle()
        // 공개 API에는 창 모드 지정이 없어 시스템이 읽는 키를 직접 넣는다. 5 = 자유 형식 창.
        options.putInt("android.activity.windowingMode", 5)
        try {
            startActivity(intent, options)
        } catch (e: RuntimeException) {
            toast("작은 창으로 열지 못했습니다: ${e.message}")
        }
    }

    private fun openMapWithPanel() {
        if (!Settings.canDrawOverlays(this)) {
            toast("'다른 앱 위에 표시'를 켠 뒤 다시 눌러 주세요")
            open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return
        }
        val intent = mapIntent() ?: return
        startActivity(intent)
        SidePanel.show(applicationContext, (resources.displayMetrics.widthPixels * 0.3f).toInt())
    }

    private fun mapIntent(): Intent? {
        val intent = packageManager.getLaunchIntentForPackage(NAVER_MAP)
        if (intent == null) toast("네이버지도가 설치되어 있지 않습니다")
        return intent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }

    private fun open(intent: Intent) {
        try {
            startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            toast("이 박스에는 해당 설정 화면이 없습니다")
        }
    }

    private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    private fun label(value: String, size: Float) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(Color.WHITE)
        setPadding(dp(4), dp(8), dp(4), dp(8))
    }

    private fun button(value: String, onClick: (View) -> Unit) = Button(this).apply {
        text = value
        minHeight = dp(56)
        setOnClickListener(onClick)
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun yesNo(value: Boolean) = if (value) "예" else "아니요"
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    companion object {
        private const val NAVER_MAP = "com.nhn.android.nmap"
        private const val MATCH = LinearLayout.LayoutParams.MATCH_PARENT

        fun clock(context: android.content.Context) = TextClock(context).apply {
            format12Hour = "h:mm"
            format24Hour = "H:mm"
            textSize = 30f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
        }
    }
}
