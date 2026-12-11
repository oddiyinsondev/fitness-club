import React, { useState } from 'react';

interface NumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'min' | 'max'
  > {
  value: number;
  onValueChange: (val: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onValueChange,
  min,
  max,
  allowDecimal = false,
  onBlur,
  onFocus,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [draftText, setDraftText] = useState('');

  const clamp = (n: number): number => {
    let res = n;
    if (typeof min === 'number') res = Math.max(min, res);
    if (typeof max === 'number') res = Math.min(max, res);
    return res;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setDraftText('');
      onValueChange(typeof min === 'number' ? Math.max(0, min) : 0);
      return;
    }

    const pattern = allowDecimal ? /^\d*\.?\d*$/ : /^\d*$/;
    if (!pattern.test(raw)) return;

    let normalized = raw;
    if (normalized.length > 1 && normalized.startsWith('0') && !normalized.startsWith('0.')) {
      normalized = normalized.replace(/^0+/, '') || '0';
    }

    const parsed = Number(normalized);
    if (Number.isNaN(parsed)) return;

    if (typeof max === 'number' && parsed > max) {
      const clamped = clamp(parsed);
      setDraftText(String(clamped));
      onValueChange(clamped);
      return;
    }

    setDraftText(normalized);
    onValueChange(parsed);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const initial = String(value);
    setDraftText(initial);
    setFocused(true);
    if (initial === '0') {
      e.target.select();
    }
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    if (draftText === '' || draftText === '.') {
      const fallback = typeof min === 'number' ? Math.max(0, min) : 0;
      onValueChange(fallback);
    } else {
      onValueChange(clamp(Number(draftText)));
    }
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={focused ? draftText : String(value)}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
};
