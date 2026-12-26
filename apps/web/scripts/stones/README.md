# Redrawing the owner's stone pack

These scripts turn the pack (`darun/stones/*.png`, 27 stones) into 1280² art for the night and day grounds. They are
offline tools; nothing here ships with the app.

`STONES_WORK` is a working folder that holds the unpacked pack at `pack/darun/stones`, plus empty `up`, `fin`, `day`,
`mask` and `w` folders. Needs `ncnn`, `opencv-python-headless`, `scikit-image`, `scipy` and `Pillow`, and the
`realesrgan-x4plus` ncnn model from the Real-ESRGAN v0.2.5.0 release (`ESRGAN_MODEL`, path without extension).

1. `1-enlarge.py $STONES_WORK/up <small PNGs>`: 4× enlargement of the small crops (06 to 25).
2. `2-night.py [numbers]`: removes the painted ground, cleans the folds, grades the light, and lays silk strands along
   the folds of the seven small singles. Writes light on black to `fin`.
3. `3-day.py [numbers]`: draws the same stones as tinted glass with alpha for a light ground. Writes to `day`, and
   each body's silhouette to `mask`.
4. `4-app.py ../../src/stone/art`: centres and sizes every stone on its silhouette and writes what the app ships:
   `night/*.webp`, `day/*.webp` and `outlines.json`.
