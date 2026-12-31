/** A phone photo is several megabytes; buyers on data need far less. */
export async function shrink(file: File): Promise<string> {
  const original = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(new Error());
    reader.readAsDataURL(file);
  });
  const image = new Image();
  await new Promise<void>((done, fail) => { image.onload = () => done(); image.onerror = () => fail(new Error()); image.src = original; });
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}
