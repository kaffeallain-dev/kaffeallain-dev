export class ImageQualityValidator {
  private static grayBuffer: Float32Array | null = null;
  private static laplacianBuffer: Float32Array | null = null;

  public static calculateBrightness(rgbaData: Uint8ClampedArray, width: number, height: number): number {
    const pixelCount = width * height;
    if (!Number.isFinite(pixelCount) || pixelCount <= 0 || rgbaData.length === 0) {
      return 0;
    }

    let totalBrightness = 0;
    const len = Math.min(rgbaData.length, pixelCount * 4);
    for (let i = 0; i < len; i += 4) {
      const r = rgbaData[i];
      const g = rgbaData[i + 1];
      const b = rgbaData[i + 2];
      totalBrightness += 0.299 * r + 0.587 * g + 0.114 * b;
    }

    return totalBrightness / pixelCount;
  }

  public static calculateBlur(rgbaData: Uint8ClampedArray, width: number, height: number): number {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 3 || height < 3) {
      return 0;
    }

    const totalPixels = width * height;
    if (!this.grayBuffer || this.grayBuffer.length < totalPixels) {
      this.grayBuffer = new Float32Array(totalPixels);
    }
    if (!this.laplacianBuffer || this.laplacianBuffer.length < totalPixels) {
      this.laplacianBuffer = new Float32Array(totalPixels);
    }
    const gray = this.grayBuffer;
    const laplacian = this.laplacianBuffer;

    const len = Math.min(rgbaData.length, totalPixels * 4);
    for (let i = 0, j = 0; i < len; i += 4, j++) {
      gray[j] = 0.299 * rgbaData[i] + 0.587 * rgbaData[i + 1] + 0.114 * rgbaData[i + 2];
    }

    let sum = 0;
    const interiorCount = (width - 2) * (height - 2);

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = rowOffset + x;
        const val =
          gray[idx - width] +
          gray[idx + width] +
          gray[idx - 1] +
          gray[idx + 1] -
          4 * gray[idx];

        laplacian[idx] = val;
        sum += val;
      }
    }

    const mean = sum / interiorCount;
    let variance = 0;

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x++) {
        const diff = laplacian[rowOffset + x] - mean;
        variance += diff * diff;
      }
    }

    return variance / interiorCount;
  }

  public static async analyzeImage(
    dataUrl: string
  ): Promise<{ blurScore: number; brightnessScore: number; quality: number }> {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return { blurScore: 500, brightnessScore: 120, quality: 1.0 };
    }
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const naturalW = img.naturalWidth || img.width;
          const naturalH = img.naturalHeight || img.height;
          if (naturalW <= 0 || naturalH <= 0) {
            resolve({ blurScore: 500, brightnessScore: 120, quality: 1.0 });
            return;
          }
          const canvas = document.createElement('canvas');
          const targetWidth = 128;
          const ratio = targetWidth / naturalW;
          canvas.width = targetWidth;
          canvas.height = Math.max(1, Math.round(naturalH * ratio));

          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            resolve({ blurScore: 500, brightnessScore: 120, quality: 1.0 });
            return;
          }

          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

          const brightnessScore = this.calculateBrightness(imageData.data, canvas.width, canvas.height);
          const blurScore = this.calculateBlur(imageData.data, canvas.width, canvas.height);

          let quality = 1.0;
          if (brightnessScore < 52 || brightnessScore > 235) quality -= 0.3;
          if (blurScore < 65) quality -= 0.4;

          resolve({
            blurScore,
            brightnessScore,
            quality: Math.max(0, Math.min(1.0, quality))
          });
        };
        img.onerror = () => reject(new Error('Failed to load image for analysis'));
        img.src = dataUrl;
      });
    } catch (error) {
      console.warn('[ImageQualityValidator] Failed to analyze image quality:', error);
      return { blurScore: 500, brightnessScore: 120, quality: 1.0 };
    }
  }
}
