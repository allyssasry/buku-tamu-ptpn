import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, X, Check, Search } from 'lucide-react';

const normalizeOption = (opt) =>
  typeof opt === 'string'
    ? { value: opt, label: opt }
    : { value: opt?.value ?? '', label: opt?.label ?? String(opt?.value ?? '') };

/**
 * Searchable dropdown:
 * - Users can scroll all options or type directly to float matching items to the top.
 * - Keeps non-matching items scrollable below a divider when typing.
 */
const SearchableSelect = ({
  options = [],
  value = '',
  onChange,
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Ketik untuk mencari atau scroll...',
  emptyText = 'Belum ada pilihan tersedia.',
  leftIcon = null,
  variant = 'pill',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const normalizedOptions = useMemo(
    () => (options || []).map(normalizeOption),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((o) => o.value === value) || null,
    [normalizedOptions, value]
  );

  const { matchedOptions, otherOptions, orderedOptions } = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery) {
      return {
        matchedOptions: normalizedOptions,
        otherOptions: [],
        orderedOptions: normalizedOptions,
      };
    }

    const scored = [];
    const rest = [];

    normalizedOptions.forEach((opt) => {
      const lower = opt.label.toLowerCase();
      const idx = lower.indexOf(cleanQuery);
      if (idx === -1) {
        rest.push(opt);
      } else {
        // Prioritize prefix match, then word-boundary match, then earlier occurrence
        const isPrefix = idx === 0 ? 0 : 1;
        const isWordStart = idx > 0 && lower[idx - 1] === ' ' ? 0 : 1;
        scored.push({ opt, score: isPrefix * 100 + isWordStart * 10 + idx });
      }
    });

    scored.sort((a, b) => a.score - b.score);
    const matched = scored.map((s) => s.opt);

    return {
      matchedOptions: matched,
      otherOptions: rest,
      orderedOptions: [...matched, ...rest],
    };
  }, [normalizedOptions, query]);

  useEffect(() => {
    setHighlightIndex(0);
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [query, isOpen]);

  const handleSelect = (option) => {
    onChange(option.value);
    setQuery('');
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setIsOpen(true);
    setTimeout(() => inputRef.current?.focus(), 10);
  };

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        orderedOptions.length > 0 ? Math.min(orderedOptions.length - 1, prev + 1) : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = orderedOptions[highlightIndex] || matchedOptions[0];
      if (target) {
        handleSelect(target);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setQuery('');
      inputRef.current?.blur();
    }
  };

  const renderHighlightedLabel = (text) => {
    const clean = query.trim();
    if (!clean) return text;
    const lowerText = text.toLowerCase();
    const idx = lowerText.indexOf(clean.toLowerCase());
    if (idx === -1) return text;

    const before = text.slice(0, idx);
    const match = text.slice(idx, idx + clean.length);
    const after = text.slice(idx + clean.length);

    return (
      <>
        {before}
        <mark
          style={{
            background: '#dcfce7',
            color: '#065f46',
            fontWeight: 700,
            padding: '0 2px',
            borderRadius: 3,
          }}
        >
          {match}
        </mark>
        {after}
      </>
    );
  };

  const selectedDisplay = selectedOption?.label || value;
  const displayInputValue = isOpen ? query : selectedDisplay;
  const activePlaceholder = isOpen
    ? selectedDisplay
      ? `Terpilih: ${selectedDisplay} (ketik untuk cari...)`
      : searchPlaceholder
    : placeholder;

  const isBoxVariant = variant === 'box';

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <div
        onClick={() => {
          setIsOpen(true);
          setTimeout(() => inputRef.current?.focus(), 10);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          borderRadius: isBoxVariant ? 10 : 9999,
          background: isOpen ? '#ffffff' : isBoxVariant ? '#ffffff' : '#f1f5f9',
          border: isOpen
            ? '1.5px solid #047857'
            : isBoxVariant
            ? '1px solid #cbd5e1'
            : '1.5px solid #e2e8f0',
          boxShadow: isOpen ? '0 0 0 3px rgba(4, 120, 87, 0.1)' : 'none',
          padding: isBoxVariant ? '0 10px 0 12px' : '0 12px 0 16px',
          transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
          cursor: 'text',
        }}
      >
        {isOpen ? (
          <Search
            size={15}
            color="#047857"
            style={{ flexShrink: 0, marginRight: 8 }}
          />
        ) : (
          leftIcon && (
            <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, marginRight: 8 }}>
              {leftIcon}
            </span>
          )
        )}

        <input
          ref={inputRef}
          type="text"
          value={displayInputValue}
          placeholder={activePlaceholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            if (!isOpen) setIsOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          aria-expanded={isOpen}
          aria-autocomplete="list"
          style={{
            flex: 1,
            minWidth: 0,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            padding: '10px 0',
            fontSize: '0.84rem',
            fontWeight: 500,
            color: value && !isOpen ? '#0f172a' : '#0f172a',
            textOverflow: 'ellipsis',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 6 }}>
          {value && (
            <button
              type="button"
              onClick={handleClear}
              title="Hapus pilihan"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                border: 'none',
                background: '#e2e8f0',
                color: '#475569',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={12} />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !isOpen;
              setIsOpen(next);
              if (next) {
                setTimeout(() => inputRef.current?.focus(), 10);
              } else {
                setQuery('');
              }
            }}
            aria-label="Buka pilihan"
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.16s ease',
            }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          ref={listRef}
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            zIndex: 60,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 16,
            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.12)',
            maxHeight: 260,
            overflowY: 'auto',
            padding: 6,
          }}
        >
          {normalizedOptions.length === 0 && (
            <div
              style={{
                padding: '10px 12px',
                fontSize: '0.8125rem',
                color: '#64748b',
                textAlign: 'center',
              }}
            >
              {emptyText}
            </div>
          )}

          {normalizedOptions.length > 0 && query.trim() !== '' && matchedOptions.length === 0 && (
            <div
              style={{
                padding: '8px 12px',
                fontSize: '0.78rem',
                color: '#b45309',
                background: '#fffbeb',
                borderRadius: 10,
                marginBottom: 4,
              }}
            >
              Tidak ditemukan yang cocok dengan &quot;{query.trim()}&quot;. Pilih dari daftar di bawah:
            </div>
          )}

          {matchedOptions.map((opt, idx) => {
            const isSelected = value === opt.value;
            const isHighlighted = highlightIndex === idx;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIndex(idx)}
                onClick={() => handleSelect(opt)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '9px 12px',
                  border: 'none',
                  borderRadius: 10,
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: isSelected ? 600 : 500,
                  background: isSelected
                    ? '#ecfdf5'
                    : isHighlighted
                    ? '#f1f5f9'
                    : 'transparent',
                  color: isSelected ? '#047857' : '#0f172a',
                }}
              >
                <span>{renderHighlightedLabel(opt.label)}</span>
                {isSelected && <Check size={15} color="#047857" style={{ flexShrink: 0 }} />}
              </button>
            );
          })}

          {otherOptions.length > 0 && (
            <>
              {matchedOptions.length > 0 && (
                <div
                  style={{
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    color: '#94a3b8',
                    padding: '6px 12px 4px',
                    borderTop: '1px solid #f1f5f9',
                    marginTop: 4,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                  }}
                >
                  Pilihan Lainnya
                </div>
              )}
              {otherOptions.map((opt, i) => {
                const flatIdx = matchedOptions.length + i;
                const isSelected = value === opt.value;
                const isHighlighted = highlightIndex === flatIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightIndex(flatIdx)}
                    onClick={() => handleSelect(opt)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '9px 12px',
                      border: 'none',
                      borderRadius: 10,
                      cursor: 'pointer',
                      fontSize: '0.84rem',
                      fontWeight: isSelected ? 600 : 500,
                      background: isSelected
                        ? '#ecfdf5'
                        : isHighlighted
                        ? '#f1f5f9'
                        : 'transparent',
                      color: isSelected ? '#047857' : '#64748b',
                    }}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <Check size={15} color="#047857" style={{ flexShrink: 0 }} />}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
