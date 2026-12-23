// Opens and shrinks one found picture beside the page (2026-12-23). A search opens hundreds of
// pictures, and shrinking each one on the page held up every other PageProof tab for a moment.
// Gives back the small picture, its real size, and its tiny 72 by 64 version for the library
// check (FC.lookOfPixels). revsearch.js shrinkPicture does the same on the page when this can't run.
onmessage = async e => {
  const { id, blob, max } = e.data;
  try {
    const big = await createImageBitmap(blob), w = big.width, h = big.height, f = Math.min(1, max / Math.max(w, h));
    let bmp = big;
    if (f < 1) { bmp = await createImageBitmap(big, { resizeWidth: Math.max(1, Math.round(w * f)), resizeHeight: Math.max(1, Math.round(h * f)), resizeQuality: 'high' }); big.close(); }
    const x = new OffscreenCanvas(72, 64).getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, 0, 0, 72, 64);
    const px = x.getImageData(0, 0, 72, 64).data;
    postMessage({ id, bmp, w, h, px }, [bmp, px.buffer]);
  } catch (x) { postMessage({ id, bad: true }); }   // not a picture
};
