import React, { useState, useRef } from 'react';
import { X, Plus } from 'lucide-react';

export const VENDOR_ITEM_OPTIONS = [
  'Kabel (UTP / Fiber Optic / Power / HDMI)',
  'Charger / Adaptor',
  'Laptop / Notebook',
  'Toolset / Kotak Perkakas',
  'Mesin Bor / Peralatan Listrik',
  'Multimeter / Alat Ukur / Tester',
  'Tangga Lipat',
  'Router / Switch / Perangkat Jaringan',
  'Unit UPS / Baterai / Sparepart',
  'Printer / Scanner / Perangkat IT',
  'Material Instalasi / Komponen',
  'APD (Helm / Rompi / Sepatu Safety)',
  'Tidak Membawa Barang',
];

const parseItems = (val) => {
  if (!val || typeof val !== 'string') return [];
  return val
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
};

const VendorItemsSelect = ({
  value = '',
  onChange,
  placeholder = '-- Pilih Barang Bawaan (Bisa Lebih dari 1) --',
  theme = 'emerald', // 'emerald' | 'amber'
}) => {
  const [selectVal, setSelectVal] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customText, setCustomText] = useState('');
  const customInputRef = useRef(null);

  const selectedItems = parseItems(value);

  const palette =
    theme === 'amber'
      ? {
          chipBg: '#fffbeb',
          chipBorder: '#fcd34d',
          chipText: '#92400e',
          btnBg: '#fef3c7',
          btnText: '#78350f',
        }
      : {
          chipBg: '#ecfdf5',
          chipBorder: '#6ee7b7',
          chipText: '#065f46',
          btnBg: '#d1fae5',
          btnText: '#064e3b',
        };

  const commitItems = (items) => {
    onChange(items.join(', '));
  };

  const handleDropdownChange = (e) => {
    const chosen = e.target.value;
    setSelectVal('');

    if (!chosen) return;

    if (chosen === '__OTHER__') {
      setShowCustomInput(true);
      setTimeout(() => customInputRef.current?.focus(), 30);
      return;
    }

    if (chosen === 'Tidak Membawa Barang') {
      setShowCustomInput(false);
      setCustomText('');
      commitItems(['Tidak Membawa Barang']);
      return;
    }

    const base = selectedItems.filter((item) => item !== 'Tidak Membawa Barang');
    if (!base.includes(chosen)) {
      commitItems([...base, chosen]);
    }
  };

  const handleAddCustom = () => {
    const trimmed = customText.trim();
    if (!trimmed) return;
    const base = selectedItems.filter((item) => item !== 'Tidak Membawa Barang');
    if (!base.includes(trimmed)) {
      commitItems([...base, trimmed]);
    }
    setCustomText('');
    setShowCustomInput(false);
  };

  const handleRemoveItem = (itemToRemove) => {
    const next = selectedItems.filter((item) => item !== itemToRemove);
    commitItems(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <select
        className="form-select"
        value={selectVal}
        onChange={handleDropdownChange}
        style={{ fontSize: '0.8125rem', background: '#ffffff' }}
      >
        <option value="">{placeholder}</option>
        {VENDOR_ITEM_OPTIONS.map((opt) => {
          const isPicked = selectedItems.includes(opt);
          return (
            <option key={opt} value={opt} disabled={isPicked && opt !== 'Tidak Membawa Barang'}>
              {isPicked ? `✓ ${opt}` : opt}
            </option>
          );
        })}
        <option value="__OTHER__">+ Lainnya (Ketik Nama Barang Manual)...</option>
      </select>

      {showCustomInput && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            ref={customInputRef}
            type="text"
            className="form-input"
            placeholder="Ketik nama barang lainnya (misal: Roll Kabel 50m)..."
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            style={{ fontSize: '0.8125rem', background: '#ffffff', flex: 1 }}
          />
          <button
            type="button"
            onClick={handleAddCustom}
            className="btn btn-secondary btn-sm"
            style={{
              background: palette.btnBg,
              color: palette.btnText,
              borderColor: palette.chipBorder,
              fontSize: '0.75rem',
              padding: '7px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              flexShrink: 0,
            }}
          >
            <Plus size={14} />
            <span>Tambah</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCustomInput(false);
              setCustomText('');
            }}
            className="btn btn-secondary btn-sm"
            style={{ padding: '7px 8px', fontSize: '0.75rem', background: '#ffffff' }}
            title="Batal"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {selectedItems.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {selectedItems.map((item) => (
            <span
              key={item}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 9px',
                borderRadius: 6,
                background: palette.chipBg,
                border: `1px solid ${palette.chipBorder}`,
                color: palette.chipText,
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => handleRemoveItem(item)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  margin: 0,
                  cursor: 'pointer',
                  color: palette.chipText,
                  display: 'inline-flex',
                  alignItems: 'center',
                  opacity: 0.8,
                }}
                title={`Hapus ${item}`}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
          Belum ada barang dipilih. Pilih dari dropdown di atas.
        </div>
      )}
    </div>
  );
};

export default VendorItemsSelect;
