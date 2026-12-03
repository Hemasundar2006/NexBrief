import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import './workspace-voice.css';

export function voiceLanguage() {
  return localStorage.getItem('nexbrief-voice-language') || 'te-IN';
}

function speak(text, language) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const message = new SpeechSynthesisUtterance(text);
  message.lang = language;
  window.speechSynthesis.speak(message);
}

const fields = [
  ['name', 'What is the package name?', 'ప్యాకేజ్ పేరు ఏమిటి?'],
  ['description', 'Describe what is included.', 'ప్యాకేజ్‌లో ఏమి ఉంటుంది?'],
  ['deliverables', 'What will you deliver?', 'క్లయింట్‌కు ఏ వీడియోలు ఇస్తారు?'],
  ['amount', 'What is the price? Say the amount in digits or enter it below.', 'ప్యాకేజ్ ధర ఎంత?'],
  ['depositPercent', 'What deposit percentage do you charge?', 'అడ్వాన్స్ ఎంత శాతం?'],
  ['revisions', 'How many revisions are included?', 'ఎన్ని రివిజన్లు ఇస్తారు?'],
  ['timeline', 'How long will delivery take?', 'డెలివరీకి ఎంత సమయం పడుతుంది?'],
  ['availability', 'When are you available for bookings?', 'బుకింగ్‌కు ఎప్పుడు అందుబాటులో ఉంటారు?'],
  ['questions', 'What should the client tell you before starting?', 'క్లయింట్‌ను ఏం అడగాలి?'],
  ['includedFeatures', 'What extra features are included?', 'ఇంకా ఏ సదుపాయాలు ఉన్నాయి?'],
  ['terms', 'What are your payment or booking terms?', 'పేమెంట్ లేదా బుకింగ్ షరతులు ఏమిటి?'],
];

export function PackageVoice({ onField }) {
  const [index, setIndex] = useState(-1);
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);
  useEffect(() => () => recognition.current?.abort(), []);
  const field = fields[index];
  const prompt = item => item?.[voiceLanguage() === 'te-IN' ? 2 : 1];

  function apply(raw) {
    const text = raw.trim();
    if (!field || !text) return;
    const key = field[0];
    let value = text;
    if (['amount', 'depositPercent', 'revisions'].includes(key)) {
      const number = text.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
      value = number ? Number(number[0]) : NaN;
      if (!Number.isFinite(value) || value < 0 || (key === 'amount' ? value < .01 || value > 10000000 : value > 100) || (key === 'revisions' && !Number.isInteger(value))) {
        setNotice('Enter a valid number for this field.');
        return;
      }
    }
    if (['deliverables', 'questions', 'includedFeatures'].includes(key)) value = text.split(/[\n;]+/).map(item => item.trim()).filter(Boolean).slice(0, 20);
    onField(key, value);
    advance();
  }

  function advance() {
    const next = index + 1;
    setAnswer('');
    setNotice('');
    setIndex(next);
    if (fields[next]) speak(prompt(fields[next]), voiceLanguage());
  }

  function listen() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setNotice('Microphone input is unavailable in this browser. Type your answer below.');
      return;
    }
    window.speechSynthesis?.cancel();
    const speech = new SpeechRecognition();
    recognition.current = speech;
    speech.lang = voiceLanguage();
    speech.onresult = event => apply(event.results[0][0].transcript);
    speech.onerror = () => setNotice('Could not hear your answer. Check microphone access or type below.');
    speech.onend = () => setListening(false);
    try { speech.start(); setListening(true); }
    catch { setNotice('Could not start the microphone. Type your answer below.'); }
  }

  return <div className="flow-card">
    {!field && <button type="button" onClick={() => { setIndex(0); speak(prompt(fields[0]), voiceLanguage()); }}>Talk to NexBrief</button>}
    {index === fields.length && <p role="status">Review your package details before saving.</p>}
    {field && <>
      <p aria-live="polite">{prompt(field)}</p>
      <div className="flow-actions">
        <button type="button" disabled={listening} onClick={listen}>{listening ? 'Listening…' : 'Speak answer'}</button>
        <input aria-label="Type your answer" value={answer} onChange={event => setAnswer(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); apply(answer); } }} />
        <button type="button" disabled={listening} onClick={() => apply(answer)}>Apply answer</button>
        <button type="button" disabled={listening} onClick={advance}>Skip</button>
      </div>
    </>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}

export function VoiceSummary() {
  const [language, setLanguage] = useState(voiceLanguage);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api('/voice-summary?offset=' + new Date().getTimezoneOffset());
        if (!active) return;
        const selected = voiceLanguage();
        const summary = selected === 'te-IN'
          ? `నమస్కారం! ఈరోజు ఇప్పటివరకు మీకు ${data.enquiries} కొత్త ఎంక్వైరీలు, ${data.orders} కొత్త ఆర్డర్లు వచ్చాయి.`
          : `Today so far, you have ${data.enquiries} new enquiries and ${data.orders} new orders.`;
        setMessage(summary);
        speak(summary, selected);
      } catch { if (active) setMessage('Could not load the daily voice summary.'); }
    }, 120000);
    return () => { active = false; clearTimeout(timer); };
  }, []);
  return <section className="ws-voice-summary" aria-label="Daily voice summary">
    <label>Voice language <select value={language} onChange={event => {
      setLanguage(event.target.value);
      localStorage.setItem('nexbrief-voice-language', event.target.value);
    }}><option value="te-IN">తెలుగు</option><option value="en-IN">English</option></select></label>
    {message && <button type="button" onClick={() => speak(message, voiceLanguage())}>Play daily voice summary</button>}
    {message && <span role="status">{message}</span>}
  </section>;
}
