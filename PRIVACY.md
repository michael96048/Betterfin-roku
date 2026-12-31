# Privacy Policy

Betterfin is a client for Roku and Fire TV. You point it at a media server you choose.

The current policy is also published at [https://betterfin.pages.dev/privacy](https://betterfin.pages.dev/privacy).

## What Betterfin does not do

- Betterfin does not include advertising or third-party tracking.
- Betterfin does not send your library, watch history, credentials, or server URL to the Betterfin service.
- Betterfin does not operate a cloud account, proxy, or hosted media server.

## What Betterfin communicates

Betterfin communicates with:

1. The media server URL that you enter. Aside from the Betterfin service described below, Betterfin talks only to that server.
2. Platform services required to run the app, including Roku Pay on Roku and Amazon In-App Purchasing on Fire TV.
3. The Betterfin service at `https://betterfin.pages.dev`, when the app checks a free trial or a purchase, when you submit **Report a Problem / Suggest a Feature**, or when automatic error reports are enabled.

Login credentials and session tokens stay on the device so the app can reconnect to your server. That data is sent only to the server you configured.

Betterfin keeps an on-device title cache of Movies and TV Series names so search can show local matches quickly. That cache stays on the device and is cleared when you sign out. Who's watching profiles are stored only on the device.

## Trial and Lifetime Unlock

Betterfin includes an app-managed 7-day free trial. After the trial, a one-time Lifetime Unlock costs $1.99. On Roku the purchase is made through Roku Pay. On Fire TV the purchase is made through Amazon In-App Purchasing. A purchase can be restored on another device signed in to the same store account.

New users are not offered unlock codes. An unlock already granted on a device stays in place.

The trial check sends an anonymous channel client identifier, the platform name, and the app version. The identifier is not a raw device ID. Purchase validation sends the store transaction identifier so the service can confirm the purchase with Roku or Amazon. Betterfin does not send a server URL or username with those requests.

## What the service stores

The Betterfin service stores:

- the anonymous channel client identifier and the trial start time
- purchase validation results
- opt-out error reports and feedback that you send

Error reports and feedback are sanitized. They do not include server addresses, usernames, passwords or tokens, IP addresses, or watch history.

## Retention and deletion

Trial and purchase records are kept so the trial and Lifetime Unlock can be honored, including after a reinstall on the same store account. Error reports and feedback are kept only as long as needed to review the report. To ask for deletion of records tied to your channel client identifier, use **Report a Problem / Suggest a Feature** in the app. Do not include server URLs, passwords, or other private data in that message.

## Refunds

Refunds are handled by Roku for Roku Pay purchases and by Amazon for Amazon In-App Purchasing. Betterfin does not process card payments.

## Automatic error reports

**Automatically Send Error Reports** is on by default. You can turn it off anytime in Betterfin Settings.

## Your media server

The administrator of the server you connect to controls how that server stores accounts, library metadata, and playback activity.

## Contact

Privacy questions should be sent with **Report a Problem / Suggest a Feature** in the app. Source code is at [https://github.com/michael96048/Betterfin-roku](https://github.com/michael96048/Betterfin-roku).
