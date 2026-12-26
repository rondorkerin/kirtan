# Kirtan

**[Sing now](https://kirtan-eta.vercel.app)**

Sing-along kirtan in the browser. A generated leader sings *Om Namah Shivaya*, you sing it back, and your voice is multiplied live into a chorus. Over about 5½ minutes it speeds up from 60 to 110 bpm while harmonium, drum, bass, hand cymbals, claps and more bass, tenor, alto and soprano voices join, then it slows to a close.

Your microphone audio is processed on your device. It is never recorded or sent anywhere.

## Run it

The site is static, with no build step:

```sh
python3 -m http.server 8123 --directory public
```

Open http://localhost:8123. Browsers allow the microphone only on `localhost` or HTTPS. Use headphones, wired if you can.

To deploy, import the repo in Vercel. `vercel.json` already points at `public/`.

## How it works

- `public/app.js` schedules the 13 rounds, lights up the lyrics, draws the lamps and mixes the sound.
- `public/worklet.js` turns one live voice into up to 16. It tracks your pitch, cuts your voice into pitch-synchronous grains, and re-sings them with different tuning, octave, delay and throat size. It also nudges them towards the current note.
- `generator/` renders the leader, chorus and band. It takes syllables from a Piper text-to-speech voice and re-pitches them with the WORLD vocoder.

## Rebuild the audio

You need Python 3 and ffmpeg. Put `ne_NP-google-medium.onnx` and its `.json` from [piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main/ne/ne_NP/google/medium) in `build/`, then:

```sh
pip install -r generator/requirements.txt
cd generator
python voices.py && python choir.py && python band.py && python pack.py
```

The tune, chords and tempo are in `generator/song.py`.

## Test

With the site running, `test/browser.cjs` drives it in Chromium with a WAV file as the microphone:

```sh
npm install --no-save playwright && npx playwright install chromium
mkdir -p build && MIC_WAV=/absolute/path/to/singing.wav node test/browser.cjs
```

It has been tested in desktop Chromium. iPhone testing is still to do.

## Licence and credits

- Code: [MIT](LICENSE).
- Audio in `public/audio`: [CC BY-SA 4.0](LICENSE-AUDIO). The voices are adapted from the Piper `ne_NP-google-medium` voice, trained on Google's Nepali speech data, [OpenSLR 43](http://www.openslr.org/43/) (CC BY-SA 4.0).
- The melody was written for this project. *Om Namah Shivaya* is a traditional mantra.
