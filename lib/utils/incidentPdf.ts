export async function canvasToPdfBase64(canvas: HTMLCanvasElement): Promise<string> {
  const imgData = canvas.toDataURL("image/jpeg", 0.95);
  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const imgHeightMm = (canvas.height / canvas.width) * pageWidthMm;

  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  let heightLeft = imgHeightMm;
  let position = 0;
  pdf.addImage(imgData, "JPEG", 0, position, pageWidthMm, imgHeightMm);
  heightLeft -= pageHeightMm;

  while (heightLeft > 0) {
    position = heightLeft - imgHeightMm;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, position, pageWidthMm, imgHeightMm);
    heightLeft -= pageHeightMm;
  }

  return pdf.output("datauristring");
}

