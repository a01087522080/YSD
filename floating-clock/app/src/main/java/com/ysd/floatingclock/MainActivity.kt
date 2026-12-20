package com.ysd.floatingclock

import android.Manifest
import android.annotation.SuppressLint
import android.content.SharedPreferences
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.MotionEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.widget.doAfterTextChanged
import com.ysd.floatingclock.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val prefs by lazy { Prefs.get(this) }
    private val colorViews = mutableListOf<View>()
    private val repeatHandler = Handler(Looper.getMainLooper())

    // 드래그나 버튼으로 위치가 바뀌면 현재 위치 표시를 갱신
    private val positionListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == Prefs.POS_X || key == Prefs.POS_Y) updatePositionLabel()
    }

    private val notificationPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* 거부해도 오버레이는 동작 */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        binding.grantButton.setOnClickListener { openOverlaySettings() }
        bindControls()
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionState()
        // 권한을 허용하고 돌아왔고 켜기 상태였다면 서비스를 다시 띄운다
        if (Settings.canDrawOverlays(this) && prefs.getBoolean(Prefs.ENABLED, false)) {
            OverlayService.start(this)
        }
        binding.overlaySwitch.isChecked = prefs.getBoolean(Prefs.ENABLED, false)
        prefs.registerOnSharedPreferenceChangeListener(positionListener)
        updatePositionLabel()
    }

    override fun onPause() {
        prefs.unregisterOnSharedPreferenceChangeListener(positionListener)
        repeatHandler.removeCallbacksAndMessages(null)
        super.onPause()
    }

    private fun refreshPermissionState() {
        val granted = Settings.canDrawOverlays(this)
        binding.permissionStatus.setText(if (granted) R.string.permission_granted else R.string.permission_needed)
        binding.grantButton.visibility = if (granted) View.GONE else View.VISIBLE
    }

    private fun openOverlaySettings() {
        startActivity(
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))
        )
    }

    private fun bindControls() = with(binding) {
        overlaySwitch.isChecked = prefs.getBoolean(Prefs.ENABLED, false)
        overlaySwitch.setOnCheckedChangeListener { button, checked ->
            if (checked && !Settings.canDrawOverlays(this@MainActivity)) {
                button.isChecked = false
                Toast.makeText(this@MainActivity, R.string.need_permission_toast, Toast.LENGTH_LONG).show()
                openOverlaySettings()
                return@setOnCheckedChangeListener
            }
            prefs.edit().putBoolean(Prefs.ENABLED, checked).apply()
            if (checked) OverlayService.start(this@MainActivity) else OverlayService.stop(this@MainActivity)
        }

        bindSwitch(showClockSwitch, Prefs.SHOW_CLOCK, true)
        bindSwitch(secondsSwitch, Prefs.SHOW_SECONDS, true)
        bindSwitch(use24hSwitch, Prefs.USE_24H, true)
        bindSwitch(dateSwitch, Prefs.SHOW_DATE, false)
        bindSwitch(shadowSwitch, Prefs.SHADOW, true)
        bindSwitch(lockSwitch, Prefs.LOCKED, false)

        memoInput.setText(prefs.getString(Prefs.MEMO, ""))
        memoInput.doAfterTextChanged { prefs.edit().putString(Prefs.MEMO, it?.toString().orEmpty()).apply() }

        val size = prefs.getInt(Prefs.TEXT_SIZE, Prefs.DEFAULT_TEXT_SIZE)
        textSizeSlider.value = size.toFloat().coerceIn(textSizeSlider.valueFrom, textSizeSlider.valueTo)
        textSizeLabel.text = getString(R.string.text_size, size)
        textSizeSlider.addOnChangeListener { _, value, _ ->
            textSizeLabel.text = getString(R.string.text_size, value.toInt())
            prefs.edit().putInt(Prefs.TEXT_SIZE, value.toInt()).apply()
        }

        val opacity = prefs.getInt(Prefs.BG_OPACITY, 0)
        bgOpacitySlider.value = opacity.toFloat()
        bgOpacityLabel.text = getString(R.string.bg_opacity, opacity)
        bgOpacitySlider.addOnChangeListener { _, value, _ ->
            bgOpacityLabel.text = getString(R.string.bg_opacity, value.toInt())
            prefs.edit().putInt(Prefs.BG_OPACITY, value.toInt()).apply()
        }

        buildColorRow()

        resetPositionButton.setOnClickListener {
            prefs.edit()
                .putInt(Prefs.POS_X, Prefs.DEFAULT_POS_X)
                .putInt(Prefs.POS_Y, Prefs.DEFAULT_POS_Y)
                .apply()
        }

        bindMoveButton(moveUp, 0, -1)
        bindMoveButton(moveDown, 0, 1)
        bindMoveButton(moveLeft, -1, 0)
        bindMoveButton(moveRight, 1, 0)
        updatePositionLabel()
    }

    /** 이동 한 번에 움직이는 거리(px). 조금/보통/많이 = 2/10/40dp. */
    private fun stepPx(): Int {
        val dp = when (binding.stepGroup.checkedButtonId) {
            R.id.stepSmall -> 2
            R.id.stepLarge -> 40
            else -> 10
        }
        return (dp * resources.displayMetrics.density).toInt().coerceAtLeast(1)
    }

    private fun moveBy(dx: Int, dy: Int) {
        val step = stepPx()
        val metrics = resources.displayMetrics
        val margin = (40 * metrics.density).toInt()
        val x = (prefs.getInt(Prefs.POS_X, Prefs.DEFAULT_POS_X) + dx * step)
            .coerceIn(0, (metrics.widthPixels - margin).coerceAtLeast(0))
        val y = (prefs.getInt(Prefs.POS_Y, Prefs.DEFAULT_POS_Y) + dy * step)
            .coerceIn(0, (metrics.heightPixels - margin).coerceAtLeast(0))
        prefs.edit().putInt(Prefs.POS_X, x).putInt(Prefs.POS_Y, y).apply()
    }

    /** 한 번 누르면 한 칸, 꾹 누르고 있으면 계속 움직인다. */
    @SuppressLint("ClickableViewAccessibility")
    private fun bindMoveButton(button: View, dx: Int, dy: Int) {
        val repeat = object : Runnable {
            override fun run() {
                moveBy(dx, dy)
                repeatHandler.postDelayed(this, REPEAT_INTERVAL_MS)
            }
        }
        button.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    moveBy(dx, dy)
                    repeatHandler.postDelayed(repeat, REPEAT_START_MS)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> repeatHandler.removeCallbacks(repeat)
            }
            false // 버튼의 눌림 효과는 그대로 둔다
        }
        // 접근성(키보드·스위치 접근)용 클릭
        button.setOnClickListener { if (button.isAccessibilityFocused) moveBy(dx, dy) }
    }

    private fun updatePositionLabel() {
        binding.positionLabel.text = getString(
            R.string.position_value,
            prefs.getInt(Prefs.POS_X, Prefs.DEFAULT_POS_X),
            prefs.getInt(Prefs.POS_Y, Prefs.DEFAULT_POS_Y),
        )
    }

    private fun bindSwitch(view: com.google.android.material.materialswitch.MaterialSwitch, key: String, default: Boolean) {
        view.isChecked = prefs.getBoolean(key, default)
        view.setOnCheckedChangeListener { _, checked -> prefs.edit().putBoolean(key, checked).apply() }
    }

    private fun buildColorRow() {
        val row: LinearLayout = binding.colorRow
        val sizePx = (40 * resources.displayMetrics.density).toInt()
        val marginPx = (6 * resources.displayMetrics.density).toInt()
        Prefs.COLORS.forEach { color ->
            val swatch = View(this).apply {
                layoutParams = LinearLayout.LayoutParams(sizePx, sizePx).apply { marginEnd = marginPx }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(color)
                }
                contentDescription = String.format("#%06X", 0xFFFFFF and color)
                setOnClickListener {
                    prefs.edit().putInt(Prefs.TEXT_COLOR, color).apply()
                    highlightSelectedColor()
                }
            }
            colorViews += swatch
            row.addView(swatch)
        }
        highlightSelectedColor()
    }

    private fun highlightSelectedColor() {
        val selected = prefs.getInt(Prefs.TEXT_COLOR, Color.WHITE)
        val strokePx = (3 * resources.displayMetrics.density).toInt()
        val thinPx = (1 * resources.displayMetrics.density).toInt().coerceAtLeast(1)
        Prefs.COLORS.forEachIndexed { i, color ->
            val bg = colorViews[i].background as GradientDrawable
            if (color == selected) {
                bg.setStroke(strokePx, ColorStateList.valueOf(0xFF3F6FD8.toInt()))
            } else {
                bg.setStroke(thinPx, ColorStateList.valueOf(Color.GRAY))
            }
        }
    }

    companion object {
        private const val REPEAT_START_MS = 400L
        private const val REPEAT_INTERVAL_MS = 60L
    }
}
