import { usePrefsStore } from "../store/prefs";
import { Switch } from "./Switch";

export function NotificationsSection() {
  const notifications = usePrefsStore((s) => s.notifications);
  const setNotifications = usePrefsStore((s) => s.setNotifications);
  const childStyle = notifications.master ? undefined : { opacity: 0.45 };

  return (
    <>
      <h3 className="settings__section-title">Notificaties</h3>
      <p className="settings__section-sub">
        Desktopmeldingen verschijnen alleen wanneer Vibemind niet de focus
        heeft.
      </p>

      <div className="settings__kv">
        <span className="settings__kv-key">Meldingen</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.master}
            onChange={(v) => setNotifications({ master: v })}
          />
        </span>
      </div>

      <div className="settings__kv" style={childStyle}>
        <span className="settings__kv-key">Pane klaar voor invoer</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.paneReady}
            disabled={!notifications.master}
            onChange={(v) => setNotifications({ paneReady: v })}
          />
        </span>
      </div>

      <div className="settings__kv" style={childStyle}>
        <span className="settings__kv-key">Gebruikslimiet bereikt</span>
        <span className="settings__kv-value">
          <Switch
            checked={notifications.limit}
            disabled={!notifications.master}
            onChange={(v) => setNotifications({ limit: v })}
          />
        </span>
      </div>

      <p className="settings__footer-note">
        De limiet-melding vult de banner in de app aan. Staat het
        limiet-gedrag op "Uit" (API-keys & accounts), dan komt er ook geen
        melding.
      </p>
    </>
  );
}
