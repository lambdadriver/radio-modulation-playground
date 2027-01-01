# Radio Modulation Playground

Version 1.1.0 · by lambdadriver

An offline teaching app that shows how FM, AM, P25 Phase 1 C4FM, and P25 Phase 2 carry a message on a radio carrier.

![Radio Modulation Playground](screenshots/01-desktop-fm.png)

## How to run

Download `Radio-Modulation-Playground.html` and open it in any browser. The file contains everything it needs; no installation or internet connection is required.

## Using the app

- Move the logarithmic carrier-frequency slider from 30 MHz to 1 GHz, or tap one of the national interoperability, Wisconsin public safety, weather, or amateur radio presets.
- Choose a modulation. For P25 Phase 2, switch between outbound H-DQPSK and inbound H-CPM.
- For FM and AM, adjust deviation or modulation depth and the audio tone.
- Pause to study the waveform. The theme button cycles through bright, dark, and red or green night vision. Dark is the default.

The display is scaled for visibility. Higher carrier frequencies produce more cycles across the screen and faster animation, using a logarithmic mapping. Waveforms are simplified illustrations, and the spectrum is an FFT of those illustrated signals. Band descriptions show typical US use; check FCC/NTIA tables for specifics.

## Capabilities

| Capability | Status | Notes |
|---|---|---|
| Offline single-file app | implemented and tested | Opened directly from disk in headless Chrome with networking disabled. |
| Log-scale frequency slider and 10 presets | implemented and tested | Carrier cycle counts and animation speed increase with frequency. |
| Typical US band lookup | implemented and tested | All presets, selected band boundaries, and fallback checked. |
| FM, AM, C4FM and Phase 2 waveforms | implemented and tested | Both Phase 2 directions are included. |
| FFT spectrum | implemented and tested | Computed from stylized signal samples; not a calibrated RF measurement. |
| FM/AM controls, random dibits, play/pause and reset | implemented and tested | Browser interaction tests. |
| Bright, dark and night-vision themes | implemented and tested | Theme and display settings are saved locally. |
| Hidden Morse-code CW mode | implemented and tested | Mouse, keyboard and emulated touchscreen input, immediate feedback, interruption handling, persistence, and reset checked. |
| Canvas resizing and high-DPI rendering | implemented and tested | Desktop and emulated mobile viewports. |
| Reduced-motion support | implemented and tested | Emulated browser preference slows animation. |
| Safari, Firefox and physical phone or tablet browsers | implemented but not tested | Uses standard HTML, CSS and JavaScript; only Chrome was tested. |
| Audible audio or Morse playback | possible but not implemented | The app is silent. |
| Saving waveform images or reports | possible but not implemented | No export control is included. |
| Transmitting, receiving or measuring real RF | not realistically supported | This is a visual teaching simulation. |
| Exact reproduction of P25 pulse shaping | not realistically supported | Digital waveforms are simplified; use a standards-compliant signal generator or analyzer for measurements. |

## Development

Edit files in `src/`, then rebuild the single HTML file:

```sh
python3 src/build.py
```

Run the browser tests with Python and Playwright installed:

```sh
python3 tests/ui_test.py
python3 tests/ui_test.py --screenshots
```

The test script uses Google Chrome at `/usr/bin/google-chrome`. Change that path if Chrome is installed elsewhere.

Frequency sources: RadioReference, NIFOG. Wisconsin weather radio was also checked with the National Weather Service, and the amateur simplex frequency with ARRL.

The interface reuses the shared shell from ICS 214 Activity Log v4.18 / COMU Field Logs.

## License

GNU General Public License v3.0. See [LICENSE](LICENSE).
