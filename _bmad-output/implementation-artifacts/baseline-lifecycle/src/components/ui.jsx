import React, { useState } from 'react';
import * as I from 'lucide-react';
import { titleize } from '../lib/utils';

export const Icon = ({ name, ...props }) => {
  const Component = I[name] || I.Circle;
  return <Component {...props} />;
};

export function Badge({ children, type }) {
  const className = type || String(children).toLowerCase().replaceAll(' ', '_');
  return <span className={`badge ${className}`}>{titleize(children)}</span>;
}

export function Stat({ icon, color, label, value, sub, onClick }) {
  return <button className="stat" onClick={onClick}><span className={`icon ${color}`}><Icon name={icon} /></span><span><small>{label}</small><strong>{value}</strong><em>{sub}</em></span><I.ChevronRight size={16} /></button>;
}

export function BarChart({ data, horizontal = false }) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return <div className={`chart ${horizontal ? 'horizontal' : ''}`}>{data.map((item) => <div className="barrow" key={item.label}><span>{item.label}</span><div className="track"><i style={{ width: `${(item.value / max) * 100}%` }} /></div><b>{item.value}</b></div>)}</div>;
}

export function Modal({ title, children, onClose }) {
  return <div className="overlay"><div className="modal"><header><div><h2>{title}</h2><p>Enter the information below to continue.</p></div><button className="plain" onClick={onClose}><I.X /></button></header>{children}</div></div>;
}

export function Form({ fields, onSave, button = 'Save' }) {
  const [values, setValues] = useState(Object.fromEntries(fields.map((field) => [field.key, field.value || ''])));
  return <form onSubmit={(event) => { event.preventDefault(); onSave(values); }} className="form">{fields.map((field) => <label key={field.key}>{field.label}{field.type === 'select' ? <select value={values[field.key]} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}>{field.options.map((option) => <option key={option}>{option}</option>)}</select> : <input required={field.required !== false} type={field.type || 'text'} value={values[field.key]} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} />}</label>)}<button className="primary">{button}</button></form>;
}

export function Card({ title, action, children }) {
  return <section className="card"><div className="cardhead"><h3>{title}</h3>{action && <button className="link">{action}<I.ArrowUpRight size={15} /></button>}</div>{children}</section>;
}

export function Table({ headers, rows }) {
  return <div className="tablewrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows}</tbody></table></div>;
}

export function Toolbar({ count, text, add, label }) {
  return <div className="toolbar"><p><b>{count}</b> {text}</p><div><button className="secondary"><I.SlidersHorizontal size={16} />Filter</button><button className="primary" onClick={add}><I.Plus size={16} />{label}</button></div></div>;
}
