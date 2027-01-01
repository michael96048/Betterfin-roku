# Privacy Policy

Betterfin is a client for Roku and Fire TV. You point it at a media server you choose.

The current policy is also published at [https://betterfin.pages.dev/privacy](https://betterfin.pages.dev/privacy).

## What stays on your devices and servers

Betterfin does not include advertising or third-party tracking. It does not send your library, watch history, credentials, or server URL to the Betterfin service. Login credentials and session tokens stay on the device and are sent only to the server you configured.

An on-device title cache of Movies and TV Series names stays on the device and is cleared when you sign out. Who's watching profiles are stored only on the device.

The administrator of the server you connect to controls how that server stores accounts, library metadata, and playback activity.

## What Betterfin communicates with

Betterfin talks to the media server URL that you enter. It also uses platform services required to run the app, including Roku account, playback, and Roku Pay services on Roku, and Amazon In-App Purchasing on Fire TV.

The Betterfin service at `https://betterfin.pages.dev` is used when the app checks the free trial, when you submit **Report a Problem / Suggest a Feature**, and when automatic error reports are on.

## Trial and Lifetime Unlock

Betterfin includes an app-managed 14-day free trial. A trial already in progress keeps its original start time and lasts 14 days from that start. After the trial, the Roku Channel Store build is unlocked with a one-time $2.99 purchase of `betterfin_lifetime` through Roku Pay. The price shown in the app comes from the Roku catalog. On Fire TV the purchase is made through Amazon In-App Purchasing. A purchase can be restored on another device signed in to the same store account.

The trial check sends a hash of the Roku channel client id, plus the platform name and app version for that request. The raw channel client id is not sent. Betterfin does not send a server URL or username with that request. The unlock itself is confirmed on the device through Roku Pay.

New users are not offered unlock codes. An unlock already granted on a device stays in place.

## What the service stores

The Betterfin service stores:

- a hash of the Roku channel client id and the trial start date
- hashed-IP rate-limit counters
- feedback you submit, including automatic error reports when that setting is on

The platform and app version may be sent with a trial check. They are not stored with the trial record.

Feedback and error reports are sanitized. They do not include server addresses, usernames, passwords or tokens, raw IP addresses, or watch history.

## Retention

- The channel client id hash and trial start date are kept for 1 year after the trial start.
- Hashed-IP rate-limit counters are kept for 24 hours.
- Feedback and automatic error reports are kept for 90 days.

To ask for deletion of the trial record tied to your channel client id hash, use **Report a Problem / Suggest a Feature** in the app. Do not include server URLs, passwords, or other private data in that message.

## Automatic error reports

**Automatically Send Error Reports** is on by default. You can turn it off anytime in Betterfin Settings.

## Refunds

Refunds are handled by Roku for Roku Pay purchases and by Amazon for Amazon In-App Purchasing. Betterfin does not process card payments.

## Contact

Privacy questions should be sent with **Report a Problem / Suggest a Feature** in the app. Source code is at [https://github.com/michael96048/Betterfin-roku](https://github.com/michael96048/Betterfin-roku).
