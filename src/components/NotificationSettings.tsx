import { usePrefsStore } from "../store/prefs";
import { Switch } from "./Switch";

export function NotificationsSection() {
  const notifications = usePrefsStore((s) => s.notifications);
  const setNotifications = usePrefsStore((s) => s.setNotifications);
  const childStyle = notifications.master ? undefined : { opacity: 0.45 };

  return (
    <>
      <h3 className="settings__section-title">Notifications</h3>
      <p className="settings__section-sub">
        Desktop notifications only appear when Vibemind is not focused.
      </p>

      <div className="settings__kv">
        <span className="settings__kv-key">Notifications</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.master}
            onChange={(v) => setNotifications({ master: v })}
          />
        </span>
      </div>

      <div className="settings__kv" style={childStyle}>
        <span className="settings__kv-key">Pane ready for input</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.paneReady}
            disabled={!notifications.master}
            onChange={(v) => setNotifications({ paneReady: v })}
          />
        </span>
      </div>

      <div className="settings__kv" style={childStyle}>
        <span className="settings__kv-key">Usage limit reached</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.limit}
            disabled={!notifications.master}
            onChange={(v) => setNotifications({ limit: v })}
          />
        </span>
      </div>

      <p className="settings__footer-note">
        The limit notification adds to the banner in the app. If the limit behaviour is set to "Off" (API keys &amp; accounts), there is no notification either.
      </p>
    </>
  );
}
