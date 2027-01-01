package kr.ysd.carlauncher

import android.app.Activity
import android.content.Intent
import android.content.pm.ResolveInfo
import android.graphics.Color
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.GridView
import android.widget.LinearLayout
import android.widget.TextView

/** 설치된 앱 전체 목록. */
class AppsActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val query = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(query, 0)
            .filter { it.activityInfo.packageName != packageName }
            .sortedBy { it.loadLabel(packageManager).toString() }

        val grid = GridView(this).apply {
            numColumns = 5
            verticalSpacing = dp(12)
            adapter = AppsAdapter(apps)
            setOnItemClickListener { _, _, position, _ ->
                choose(apps[position])
            }
        }
        val slot = intent.getIntExtra(EXTRA_SLOT, NO_SLOT)
        val store = DockApps(this)
        val header = TextView(this).apply {
            textSize = 17f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setPadding(0, dp(14), 0, dp(14))
            if (slot in store.load().indices) {
                text = "바꿀 앱을 고르세요 · 여기를 누르면 이 자리에서 뺍니다"
                setOnClickListener { store.remove(slot); finish() }
            } else {
                text = "하단 바에 넣을 앱을 고르세요"
            }
        }
        // Open-Meteo와 CAMS 데이터를 쓰려면 출처를 밝혀야 한다.
        val credit = TextView(this).apply {
            text = "날씨: Open-Meteo.com · 미세먼지: Open-Meteo, CAMS"
            textSize = 11f
            gravity = Gravity.CENTER
            setTextColor(Color.LTGRAY)
            setPadding(0, dp(6), 0, dp(6))
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
            if (slot != NO_SLOT) addView(header)
            addView(grid, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(credit)
        })
    }

    private fun choose(app: ResolveInfo) {
        val slot = intent.getIntExtra(EXTRA_SLOT, NO_SLOT)
        if (slot == NO_SLOT) {
            launch(app)
        } else {
            DockApps(this).set(slot, app.activityInfo.packageName)
            finish()
        }
    }

    private fun launch(app: ResolveInfo) {
        if (app.activityInfo.packageName == NAVER_MAP) {
            openSafely(Intent(this, MainActivity::class.java))
            finish()
            return
        }
        openSafely(
            Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setClassName(app.activityInfo.packageName, app.activityInfo.name)
        )
        finish()
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    override fun onStop() {
        super.onStop()
        finish()
    }

    companion object {
        const val EXTRA_SLOT = "slot"
        private const val NO_SLOT = -1
    }

    private inner class AppsAdapter(private val apps: List<ResolveInfo>) : BaseAdapter() {
        override fun getCount() = apps.size
        override fun getItem(position: Int) = apps[position]
        override fun getItemId(position: Int) = position.toLong()

        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
            val view = convertView as? TextView ?: TextView(this@AppsActivity).apply {
                gravity = Gravity.CENTER
                textSize = 14f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setTextColor(Color.WHITE)
                setPadding(dp(4), dp(10), dp(4), dp(10))
                compoundDrawablePadding = dp(6)
            }
            val app = apps[position]
            val icon = app.loadIcon(packageManager).apply { setBounds(0, 0, dp(60), dp(60)) }
            view.text = app.loadLabel(packageManager)
            view.setCompoundDrawables(null, icon, null, null)
            return view
        }
    }
}
