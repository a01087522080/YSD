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
import android.widget.TextView

/** 설치된 앱 전체 목록. */
class AppsActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val query = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = packageManager.queryIntentActivities(query, 0)
            .filter { it.activityInfo.packageName != packageName }
            .sortedBy { it.loadLabel(packageManager).toString() }

        setContentView(GridView(this).apply {
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
            numColumns = 5
            verticalSpacing = dp(12)
            adapter = AppsAdapter(apps)
            setOnItemClickListener { _, _, position, _ ->
                launch(apps[position])
            }
        })
    }

    private fun launch(app: ResolveInfo) {
        openSafely(
            Intent(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .setClassName(app.activityInfo.packageName, app.activityInfo.name)
        )
        finish()
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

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
