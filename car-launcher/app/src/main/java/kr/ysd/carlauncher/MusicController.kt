package kr.ysd.carlauncher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.SystemClock
import android.provider.Settings
import android.service.notification.NotificationListenerService

/** 시스템이 재생 중인 음악 정보를 알려 주려면 알림 접근 권한을 가진 서비스가 있어야 한다. */
class MusicAccessService : NotificationListenerService()

data class MusicState(
    val allowed: Boolean,
    val title: String? = null,
    val artist: String? = null,
    val app: String? = null,
    val art: Bitmap? = null,
    val playing: Boolean = false
)

class MusicController(
    private val context: Context,
    private val onChange: (MusicState) -> Unit
) {
    private val sessions =
        context.getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager
    private val component = ComponentName(context, MusicAccessService::class.java)
    private var allowed = false
    private var current: MediaController? = null

    private val sessionsChanged =
        MediaSessionManager.OnActiveSessionsChangedListener { select(it.orEmpty()) }

    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = publish()
        override fun onPlaybackStateChanged(state: PlaybackState?) = publish()
    }

    fun start() {
        try {
            sessions.addOnActiveSessionsChangedListener(sessionsChanged, component)
            allowed = true
            select(sessions.getActiveSessions(component))
        } catch (e: SecurityException) {
            allowed = false
            publish()
        }
    }

    fun stop() {
        sessions.removeOnActiveSessionsChangedListener(sessionsChanged)
        current?.unregisterCallback(callback)
        current = null
    }

    fun playPause() {
        val controller = current
        when {
            controller == null -> openApp()
            isPlaying(controller) -> controller.transportControls.pause()
            else -> controller.transportControls.play()
        }
    }

    fun previous() {
        current?.transportControls?.skipToPrevious()
    }

    fun next() {
        current?.transportControls?.skipToNext()
    }

    /** 재생 위치(0~1). 길이를 알 수 없으면 null. */
    fun progress(): Float? {
        val controller = current ?: return null
        val duration = controller.metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0
        val state = controller.playbackState ?: return null
        if (duration <= 0) return null
        val elapsed =
            if (isPlaying(controller)) SystemClock.elapsedRealtime() - state.lastPositionUpdateTime
            else 0
        val position = state.position + elapsed * state.playbackSpeed
        return (position / duration).coerceIn(0f, 1f)
    }

    fun openApp() {
        if (!allowed) {
            context.openSafely(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            return
        }
        val target = current?.packageName ?: YOUTUBE_MUSIC
        context.packageManager.getLaunchIntentForPackage(target)?.let { context.openSafely(it) }
    }

    private fun select(controllers: List<MediaController>) {
        current?.unregisterCallback(callback)
        current = controllers.firstOrNull { isPlaying(it) } ?: controllers.firstOrNull()
        current?.registerCallback(callback)
        publish()
    }

    private fun publish() {
        val metadata = current?.metadata
        onChange(
            MusicState(
                allowed = allowed,
                title = metadata?.getString(MediaMetadata.METADATA_KEY_TITLE),
                artist = metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST),
                app = current?.let { appName(it.packageName) },
                art = metadata?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
                    ?: metadata?.getBitmap(MediaMetadata.METADATA_KEY_ART),
                playing = current?.let { isPlaying(it) } ?: false
            )
        )
    }

    private fun appName(packageName: String): String? = try {
        val info = context.packageManager.getApplicationInfo(packageName, 0)
        context.packageManager.getApplicationLabel(info).toString()
    } catch (e: PackageManager.NameNotFoundException) {
        null
    }

    private fun isPlaying(controller: MediaController) =
        controller.playbackState?.state == PlaybackState.STATE_PLAYING

    private companion object {
        const val YOUTUBE_MUSIC = "com.google.android.apps.youtube.music"
    }
}
