import fs from "node:fs/promises";
import path from "node:path";
import PizZip from "pizzip";
import PDFDocument from "pdfkit";
import { registerStdFonts } from "pdfkit";
import Helvetica from "pdfkit/standard-fonts/Helvetica";
import HelveticaBold from "pdfkit/standard-fonts/HelveticaBold";

const ROOT = path.resolve(process.cwd(), "..");
const TEMPLATE = path.join(ROOT, "FOTOGRAFLI_DENETİM_RAPORU_ŞABLON.docx");
// Bu özet, projedeki 6331 sayılı Kanun PDF'i ve Bina Yangın Yönetmeliği referans
// alınarak oluşturuldu. PDF worker'ını istek anında çalıştırmak Next.js dev sunucusunda
// hataya yol açtığından, düzenleme bağlamı güvenli bir sunucu sabiti olarak tutulur.
const REGULATION_CONTEXT = `
6331 SAYILI İŞ SAĞLIĞI VE GÜVENLİĞİ KANUNU — Adalet Bakanlığı UYAP Mevzuat metnine dayalı konu özeti:
Madde 4: İşveren çalışanların işle ilgili sağlık ve güvenliğini sağlamak, gerekli önlemleri almak, uygunsuzlukları gidermek ve risk değerlendirmesi yapmak/yaptırmakla yükümlüdür.
Madde 5: Risklerden kaçınma, kaçınılamayan riskleri analiz etme, kaynağında mücadele, tehlikeliyi daha az tehlikeliyle değiştirme ve toplu korunmaya öncelik ilkeleri.
Madde 10: İşyerinin tertip ve düzeni, ekipman ve maruziyetler dikkate alınarak risk değerlendirmesi ve kontrol tedbirlerinin belirlenmesi.
Madde 11-12: Acil durumları belirleme, etkilerini sınırlama, plan/tahliye düzeni, yangınla mücadele görevlileri ve ekipmanları.
Madde 16-17: Çalışanların riskler ve koruyucu tedbirler hakkında bilgilendirilmesi ve eğitimi.
Resmî metin: https://mevzuat.adalet.gov.tr/mevzuat/104308?query=6331

BİNALARIN YANGINDAN KORUNMASI HAKKINDA YÖNETMELİK — Çevre, Şehircilik ve İklim Değişikliği Bakanlığının Mayıs 2026 güncellemeli uygulama kılavuzuna dayalı konu başlıkları:
Yönetmelik; bina tasarımı, yapımı, kullanımı, bakımı ve işletiminde yangının önlenmesi ve can/mal kaybının azaltılmasına yönelik tedbir, organizasyon, eğitim ve denetimi kapsar. Fotoğrafla ilgiliyse kaçış yolu ve çıkışlar, kapılar, yangın bölmeleri, yangın algılama ve söndürme donanımı, acil durum organizasyonu ve bakım kayıtları bakımından uygun bölüm/maddeyi kullan. Bina kullanım sınıfı, yüksekliği, alanı veya sistem kapasitesi fotoğraftan çıkarılamaz; kullanıcı vermediyse varsayma. Yeni yayımlanan sürüm 1 Ocak 2028'de yürürlüğe girecektir; rapor denetim tarihi 2028 öncesiyse halen yürürlükte olan metne göre değerlendir ve gelecekteki sürümü yürürlükteymiş gibi uygulama.
Resmî Bakanlık kılavuzu: https://webdosya.csb.gov.tr/v2/meslekihizmetler/2026/05/Binalar-n-Yang-n-Korunmas-Hakk-nda-Y-netmelik-K-lavuzu-20260507112134.pdf`;

export async function POST(request) {
  try {
    const data = await request.json();
    validate(data);
    const records = data.records || [{ finding: data.finding, location: data.location, photos: data.photos }];
  const analysis = data.analysis || await Promise.all(records.map((record) => analyse(record)));
    if (data.action === "preview") return Response.json({ analysis });
    if (data.action === "pdf") {
      const file = await createPdf(data, analysis);
      return new Response(file, { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=FOTOGRAFLI_DENETIM_RAPORU.pdf" } });
    }
    const file = await fillTemplate(data, analysis);
    return new Response(file, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": "attachment; filename=FOTOGRAFLI_DENETIM_RAPORU.docx" } });
  } catch (error) {
    console.error("Report generation failed", error);
    return Response.json({ message: error.message || "Rapor oluşturulamadı." }, { status: 500 });
  }
}

function validate(data) {
  if (!data.schoolName?.trim() || !data.inspectionDate || !data.inspector?.trim() || !data.reportNumber?.trim()) throw new Error("Rapor üst bilgilerini eksiksiz doldurun.");
  const records = data.records || [data];
  if (!Array.isArray(records) || records.length === 0) throw new Error("En az bir uygunsuzluk kaydı ekleyin.");
  records.forEach((record, index) => {
    if (!record.finding?.trim()) throw new Error(`${index + 1}. kayıtta tespit bilgisini doldurun.`);
    if (!record.location?.trim()) throw new Error(`${index + 1}. kayıtta yer bilgisini doldurun.`);
    if (!Array.isArray(record.photos) || !record.photos.length) throw new Error(`${index + 1}. kayda fotoğraf ekleyin.`);
  });
}

async function analyse(data) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY tanımlı değil. .env.local dosyasına sunucu anahtarınızı ekleyin.");
  const regulations = REGULATION_CONTEXT;
  const prompt = `İş güvenliği denetim raporu için verilen fotoğrafı, kısa tespiti ve yer bilgisini esas alarak yalnızca JSON üret. Tespit: ${data.finding}\nYer: ${data.location}\n\nİNTERNETTEN DOĞRULANMIŞ MEVZUAT KAYNAK ÖZETİ:\n${regulations}\n\nKurallar: (1) Tespit ve tedbir yalnızca fotoğraf, kullanıcı metni ve kaynak özetinden çıkarılabilir. (2) Her atıf ilgili riski doğrudan düzenlemeli. (3) Madde numarası kaynak özetinde doğrulanmıyorsa uydurma. (4) Uygulanabilir önlem yaz; kaynaklarda bulunmayan eşik veya yükümlülük icat etme. (5) deadlineDate alanı yalnızca şu iki seçenekten tam biri olsun: "Süreklilik arz eder" veya "En kısa sürede". Seçimi tehlikenin aciliyetine ve mevzuat dayanağına göre yap; kullanıcıdan sorma. (6) Fotoğraf yetersizse bunu tespitte belirt. JSON şeması: {"detailedFinding":"","requiredMeasure":"","deadlineDate":"","legalBasis":""}.`;
  const content = [{ type: "text", text: prompt }, ...data.photos.slice(0, 4).map((photo) => ({ type: "image_url", image_url: { url: photo.src } }))];
  const messages = [{ role: "system", content: "İş sağlığı ve güvenliği uzmanına yardımcı olan, ihtiyatlı bir Türkçe rapor asistanısın." }, { role: "user", content }];
  const models = [...new Set([process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "openrouter/free"])];
  let result;
  let lastError;
  for (const model of models) {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "HTTP-Referer": "http://localhost:3000", "X-Title": "Is Guvenligi Raporlama" }, body: JSON.stringify({ model, messages, response_format: { type: "json_object" }, temperature: 0.2 }) });
    if (response.ok) { result = await response.json(); break; }
    const errorBody = await response.text();
    let detail = errorBody;
    try { detail = JSON.parse(errorBody)?.error?.message || JSON.parse(errorBody)?.message || errorBody; } catch {}
    lastError = { status: response.status, detail, model };
    console.error("OpenRouter error", lastError);
    if (response.status !== 429 && response.status !== 503) break;
    if (model !== models.at(-1)) await new Promise((resolve) => setTimeout(resolve, 700));
  }
  if (!result) {
    const suffix = lastError?.status === 429 ? "Ücretsiz model kotası veya sağlayıcı kapasitesi dolu; kısa süre sonra tekrar deneyin ya da OpenRouter hesabınıza kredi ekleyin." : String(lastError?.detail || "Bilinmeyen hata").slice(0, 420);
    throw new Error(`OpenRouter hatası (${lastError?.status || 500}): ${suffix}`);
  }
  const text = result.choices?.[0]?.message?.content;
  try {
    const parsed = JSON.parse(text);
    parsed.deadlineDate = parsed.deadlineDate === "Süreklilik arz eder" ? parsed.deadlineDate : "En kısa sürede";
    return parsed;
  } catch { throw new Error("YZ yanıtı rapor formatında alınamadı."); }
}

async function createPdf(data, analysis) {
  const reportRecords = data.records || [{ finding: data.finding, location: data.location, photos: data.photos }];
  const reportAnalyses = Array.isArray(analysis) ? analysis : [analysis];
  // PDFKit needs its standard font data registered explicitly in bundled serverless builds.
  registerStdFonts(Helvetica, HelveticaBold);
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 42, bottom: 38, left: 44, right: 44 }, autoFirstPage: true });
  const turkishFont = path.join(process.cwd(), "public", "fonts", "LiberationSans-Regular.ttf");
  const turkishBold = path.join(process.cwd(), "public", "fonts", "LiberationSans-Bold.ttf");
  await Promise.all([fs.access(turkishFont), fs.access(turkishBold)]);
  doc.registerFont("Turkish", turkishFont);
  doc.registerFont("Turkish-Bold", turkishBold);
  const regular = "Turkish";
  const bold = "Turkish-Bold";
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const finished = new Promise((resolve, reject) => { doc.on("end", resolve); doc.on("error", reject); });
  const pageWidth = doc.page.width - 88; const top = 132; const headerHeight = 36;
  const columns = [34, 205, 250, 76, pageWidth - 34 - 205 - 250 - 76 - 54, 54];
  const labels = ["No", "TESPİT EDİLEN HUSUS / UYGUNSUZLUK", "FOTOĞRAF", "YER", "ALINMASI GEREKEN ÖNLEM", "TERMİN TARİHİ"];
  const metaTop = 86; const metaRowHeight = 23; const metaWidths = [96, 283, 110, pageWidth - 489];
  const metaRows = [["OKUL / KURUM ADI", data.schoolName, "DENETLEME TARİHİ", formatDate(data.inspectionDate)], ["DENETİMİ YAPAN BİRİM/İGU", data.inspector, "RAPOR NO", data.reportNumber]];
  const drawPageHeader = () => {
    doc.font(bold).fontSize(13).fillColor("#111").text("BİNGÖL İL MİLLÎ EĞİTİM MÜDÜRLÜĞÜ\nİŞ SAĞLIĞI VE GÜVENLİĞİ BİRİMİ\nTESPİT EDİLEN İSG UYGUNSUZLUKLARI RAPORU", 44, 18, { width: pageWidth, align: "center", lineGap: 1 });
    metaRows.forEach((row, rowIndex) => {
      let metaX = 44;
      row.forEach((value, colIndex) => {
        const width = metaWidths[colIndex];
        doc.rect(metaX, metaTop + rowIndex * metaRowHeight, width, metaRowHeight).fillAndStroke("#fff", "#202020");
        doc.font(colIndex % 2 === 0 ? bold : regular).fontSize(colIndex % 2 === 0 ? 7 : 8).fillColor("#111").text(String(value), metaX + 4, metaTop + rowIndex * metaRowHeight + 7, { width: width - 8, height: metaRowHeight - 9, align: colIndex % 2 === 0 ? "center" : "left", valign: "center" });
        metaX += width;
      });
    });
    let x = 44;
    labels.forEach((label, i) => { const w = columns[i]; doc.rect(x, top, w, headerHeight).fillAndStroke("#d9e2f3", "#202020"); doc.fillColor("#111").font(bold).fontSize(8).text(label, x + 3, top + 5, { width: w - 6, height: headerHeight - 10, align: "center", valign: "center" }); x += w; });
  };
  const recordsPerPage = reportRecords.length === 1 ? 1 : 2;
  const rowHeight = recordsPerPage === 1 ? 338 : 190;
  drawPageHeader();
  reportRecords.forEach((record, index) => {
    if (index > 0 && index % recordsPerPage === 0) {
      doc.addPage({ size: "A4", layout: "landscape", margins: { top: 42, bottom: 38, left: 44, right: 44 } });
      drawPageHeader();
    }
    const rowY = top + headerHeight + (index % recordsPerPage) * rowHeight;
    const itemAnalysis = reportAnalyses[index] || {};
    const values = [`${index + 1}.`, itemAnalysis.detailedFinding || record.finding || "", "", record.location || "", itemAnalysis.requiredMeasure || "", itemAnalysis.deadlineDate || ""];
    let x = 44;
    values.forEach((value, i) => {
      const w = columns[i];
      doc.rect(x, rowY, w, rowHeight).fillAndStroke("#fff", "#202020");
      if (i === 2) {
        const photo = record.photos?.[0];
        const match = String(photo?.src || "").match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
        if (match) doc.image(Buffer.from(match[2], "base64"), x + 5, rowY + 8, { fit: [w - 10, rowHeight - 16], align: "center", valign: "center" });
      } else {
        const vertical = i === 3 || i === 5;
        doc.save(); doc.font(i === 0 ? bold : regular).fontSize(i === 0 ? 11 : 9).fillColor("#111");
        if (vertical) { doc.rotate(90, { origin: [x + w / 2, rowY + rowHeight / 2] }).text(String(value), x + w / 2 - rowHeight / 2 + 4, rowY + rowHeight / 2 - 5, { width: rowHeight - 8, height: w - 8, align: "center" }); }
        else doc.text(String(value), x + 7, rowY + 10, { width: w - 14, height: rowHeight - 20, align: i === 4 ? "center" : "left", valign: "center", lineGap: 2 });
        doc.restore();
      }
      x += w;
    });
    if (index % recordsPerPage === recordsPerPage - 1 || index === reportRecords.length - 1) {
      doc.font(regular).fontSize(8).fillColor("#555").text("İş Sağlığı ve Güvenliği Denetim Raporu", 44, rowY + rowHeight + 8, { width: pageWidth, align: "center" });
    }
  });
  doc.end(); await finished; return Buffer.concat(chunks);
}

async function fillTemplate(data, analysis) {
  const zip = new PizZip(await fs.readFile(TEMPLATE));
  let xml = zip.file("word/document.xml").asText();
  const tables = xml.match(/<w:tbl[\s\S]*?<\/w:tbl>/g);
  if (!tables || tables.length < 2) throw new Error("Word şablonu beklenen tabloları içermiyor.");
  tables[0] = updateTable(tables[0], [null, data.schoolName, null, formatDate(data.metadataDate), null, data.inspectorName, null, data.reportNumber]);
  const imageXml = addImages(zip, data.photos);
  tables[1] = updateTable(tables[1], [null, null, null, null, null, null, "1", analysis.detailedFinding, imageXml, data.location || analysis.location || data.buildingType || "Belirtilmedi", analysis.requiredMeasure, analysis.deadlineDate]);
  let i = 0; xml = xml.replace(/<w:tbl[\s\S]*?<\/w:tbl>/g, () => tables[i++]);
  zip.file("word/document.xml", xml);
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

function updateTable(table, values) {
  let cellIndex = 0;
  return table.replace(/<w:tc[\s\S]*?<\/w:tc>/g, (cell) => {
    const value = values[cellIndex++];
    return value === null || value === undefined ? cell : replaceCell(cell, value);
  });
}
function replaceCell(cell, value) {
  const props = cell.match(/<w:tcPr[\s\S]*?<\/w:tcPr>/)?.[0] || "";
  const body = value.includes("<w:drawing") ? value : textParagraphs(value);
  return `<w:tc>${props}${body}</w:tc>`;
}
function textParagraphs(text) { return String(text || "").split(/\n+/).map((line) => `<w:p><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`).join(""); }
function escapeXml(text) { return String(text).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]); }
function formatDate(date) { return date ? new Intl.DateTimeFormat("tr-TR").format(new Date(`${date}T12:00:00`)) : ""; }

function addImages(zip, photos) {
  let rels = zip.file("word/_rels/document.xml.rels").asText();
  let contentTypes = zip.file("[Content_Types].xml").asText();
  const drawings = photos.slice(0, 4).map((photo, index) => {
    const match = String(photo.src).match(/^data:image\/(png|jpe?g);base64,(.+)$/i); if (!match) return "";
    const extension = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase(); const name = `inspection-${index + 1}.${extension}`; const relation = `rIdInspection${index + 1}`;
    zip.file(`word/media/${name}`, Buffer.from(match[2], "base64"));
    rels = rels.replace("</Relationships>", `<Relationship Id="${relation}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/></Relationships>`);
    const mime = extension === "png" ? "image/png" : "image/jpeg";
    if (!contentTypes.includes(`Extension="${extension}"`)) contentTypes = contentTypes.replace("</Types>", `<Default Extension="${extension}" ContentType="${mime}"/></Types>`);
    const id = 700 + index; return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1905000" cy="1428750"/><wp:docPr id="${id}" name="Denetim fotoğrafı ${index + 1}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relation}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1905000" cy="1428750"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }).join("");
  zip.file("word/_rels/document.xml.rels", rels); zip.file("[Content_Types].xml", contentTypes); return drawings || textParagraphs("Fotoğraf eklenemedi");
}
