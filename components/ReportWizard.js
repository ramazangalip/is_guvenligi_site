"use client";

import { useState } from "react";

const blankRecord = () => ({ id: crypto.randomUUID(), finding: "", location: "", photo: null });

export default function ReportWizard() {
  const [schoolName, setSchoolName] = useState("");
  const [inspectionDate, setInspectionDate] = useState("");
  const [inspector, setInspector] = useState("");
  const [reportNumber, setReportNumber] = useState("");
  const [records, setRecords] = useState([blankRecord()]);
  const [analysis, setAnalysis] = useState([]);
  const [pdfUrl, setPdfUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const updateRecord = (id, patch) => setRecords((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  const addPhoto = (id, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => updateRecord(id, { photo: { name: file.name, src: reader.result } });
    reader.readAsDataURL(file);
  };

  const submit = async () => {
    setBusy(true); setError("");
    try {
      const payloadRecords = records.map(({ finding, location, photo }) => ({ finding, location, photos: photo ? [photo] : [] }));
      const body = { schoolName, inspectionDate, inspector, reportNumber, records: payloadRecords, action: "preview" };
      const response = await fetch("/api/generate-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Değerlendirme oluşturulamadı.");
      setAnalysis(result.analysis);
      const pdfResponse = await fetch("/api/generate-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, action: "pdf", analysis: result.analysis }) });
      if (!pdfResponse.ok) { const issue = await pdfResponse.json(); throw new Error(issue.message || "PDF hazırlanamadı."); }
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(await pdfResponse.blob()));
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  };

  const ready = schoolName.trim() && inspectionDate && inspector.trim() && reportNumber.trim() && records.length && records.every((r) => r.finding.trim() && r.location.trim() && r.photo);
  return <main className="report-shell">
    <header className="page-heading"><p>İŞ SAĞLIĞI VE GÜVENLİĞİ</p><h1>Denetim raporu oluştur</h1><span>Kurum bilgilerini ve bir veya daha fazla uygunsuzluk kaydını ekleyin.</span></header>
    <section className="form-panel">
      <div className="report-details">
        <label className="field">OKUL / KURUM ADI<input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} placeholder="Okul veya kurum adı" /></label>
        <label className="field">DENETLEME TARİHİ<input type="date" value={inspectionDate} onChange={(e) => setInspectionDate(e.target.value)} /></label>
        <label className="field">DENETİMİ YAPAN BİRİM / İGU<input value={inspector} onChange={(e) => setInspector(e.target.value)} placeholder="Ad soyad / unvan" /></label>
        <label className="field">RAPOR NO<input value={reportNumber} onChange={(e) => setReportNumber(e.target.value)} placeholder="Rapor numarası" /></label>
      </div>
      {records.map((record, index) => <article className="record-card" key={record.id}>
        <div className="record-heading"><h2>Kayıt {index + 1}</h2>{records.length > 1 && <button type="button" className="remove-record" onClick={() => setRecords((items) => items.filter((item) => item.id !== record.id))}>Kaydı kaldır</button>}</div>
        <label className="field">TESPİT EDİLEN HUSUS / UYGUNSUZLUK<textarea rows="3" maxLength={600} value={record.finding} onChange={(e) => updateRecord(record.id, { finding: e.target.value })} placeholder="Kısa tespiti yazın" /></label>
        <label className="field">FOTOĞRAF<input type="file" accept="image/jpeg,image/png" onChange={(e) => addPhoto(record.id, e.target.files?.[0])} />{record.photo && <img className="photo-thumb" src={record.photo.src} alt={`Kayıt ${index + 1} fotoğrafı`} />}</label>
        <label className="field">YER<input value={record.location} onChange={(e) => updateRecord(record.id, { location: e.target.value })} placeholder="Denetlenen alanın yeri" /></label>
      </article>)}
      <button type="button" className="btn-secondary add-record" onClick={() => setRecords((items) => [...items, blankRecord()])}>+ Başka uygunsuzluk ekle</button>
      {error && <p role="alert" className="error-message">{error}</p>}
      <button className="btn-primary" disabled={!ready || busy} onClick={submit}>{busy ? "Kayıtlar değerlendiriliyor…" : "Değerlendir ve PDF oluştur"}</button>
    </section>
    {analysis.length > 0 && <section className="preview-panel"><div className="preview-head"><h2>PDF rapor önizlemesi</h2>{pdfUrl && <a className="btn-secondary" href={pdfUrl} download="ISG_Denetim_Raporu.pdf">PDF indir</a>}</div>{analysis.map((item, index) => <div className="analysis-record" key={index}><h3>Kayıt {index + 1}</h3><p><b>Detaylandırılmış tespit:</b> {item.detailedFinding}</p><p><b>Alınması gereken önlem:</b> {item.requiredMeasure}</p><p><b>Termin:</b> {item.deadlineDate}</p></div>)}{pdfUrl && <iframe title="PDF rapor önizlemesi" src={pdfUrl} />}</section>}
  </main>;
}
