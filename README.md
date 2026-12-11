# Tab Faders

Tab Faders is a free, ad-free volume mixer for desktop Chrome. Keep a lecture at its original volume, turn a piano track down to 20%, and close the popup. Both tabs keep playing at the levels you set.

<img src="docs/screenshots/two-tab-mix.png" width="384" alt="Tab Faders mixer showing the lecture at 100% and the piano track at 20%, each with its own fader and mute button.">

## Install in Chrome

Requires **desktop Chrome 116 or later**. You can load the extension directly from this repository without a build step.

1. On GitHub, choose **Code → Download ZIP** and extract it to a folder you plan to keep. You can also clone the repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder that contains `manifest.json`.
4. Open Chrome’s **Extensions** menu and pin **Tab Faders** so the mixer is one click away.

## Make your first mix

1. Start a lecture in one tab and music in another. On the lecture tab, open **Tab Faders** and click **Add to mixer**. Its fader starts at **100%**.
2. Under **Tabs playing audio**, click the music tab’s title to switch to it. Open Tab Faders there and click **Add to mixer**.
3. Click the music tab’s percentage, type **20**, and press **Enter**. Close the popup when the balance sounds right. Reopen it to adjust either tab.

<img src="docs/screenshots/add-tab.png" width="384" alt="The popup before adding the lecture, with an Add to mixer button and links to the two tabs playing audio.">

## Mixer controls

| Control | What it does |
| --- | --- |
| Volume slider | Adjusts one tab from 0% to 600%. Focus the slider and use the arrow keys for 1% steps. |
| Percentage field | Sets an exact whole-number level. Press **Enter** to apply it. |
| Mute / Unmute | Silences a tab and restores its previous level when you unmute. |
| Reset to 100% | Returns the tab to its original level and unmutes it. |
| Tab title | Switches to that tab. |
| Remove | Releases the tab from the mixer and hands playback back to Chrome. |

The fader scales the audio coming from the site’s player. If a tab is silent, check the player’s volume and play/pause control. Boosting a loud source above 100% can cause distortion. Closing a tab ends its mix, and restarting Chrome clears all channels.

## How it works

When you add a tab, the [service worker](background.js) requests its audio stream. A [hidden extension page](audio.js) routes that stream through a separate Web Audio gain node to your speakers. At 20%, the node multiplies the signal by 0.2. The audio graph keeps running when the [mixer popup](mixer.js) closes.

Audio stays in memory on your device. The extension makes no recordings or network requests and includes no analytics or external dependencies.

| Chrome permission | Why Tab Faders uses it |
| --- | --- |
| `activeTab` and `tabCapture` | Capture audio from the tab where you open the extension and click **Add to mixer**. |
| `tabs` | Read tab titles and URLs to show audio sources, check whether a tab can be added, and switch tabs. |
| `offscreen` | Keep the audio mixer running after you close the popup. |

Chrome shows a capture indicator while a tab is in the mix. Internal pages such as `chrome://extensions` and the Chrome Web Store restrict capture. If a video player keeps browser controls visible in full screen, try browser full screen with **F11** on Windows or **Control–Command–F** on macOS.
