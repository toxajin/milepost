import { useEffect, useId, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { streetDirectory, suggest, type Match } from '../lib/address-search';

export function AddressInput({
  label,
  value,
  change,
  calculate,
  preview,
}: {
  label: 'From' | 'To';
  value: string;
  change: (address: string, selected?: boolean) => void;
  calculate: () => void;
  preview: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(-1);
  const [directory, setDirectory] = useState<Awaited<ReturnType<typeof streetDirectory>>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (preview) return;
    let mounted = true;
    streetDirectory().then(
      (data) => {
        if (mounted) setDirectory(data);
      },
      () => {
        if (mounted) setFailed(true);
      },
    );
    return () => {
      mounted = false;
    };
  }, [preview]);

  const ready =
    searching &&
    value.trim().length >= 2 &&
    (active >= 0 || !/,\s*(?:on|ontario)(?:,?\s+canada)?\s*$/i.test(value));
  const options = ready ? suggest(value, directory) : [];
  const open = ready && options.length > 0;
  const selected = open ? options[active] : undefined;
  function close() {
    setSearching(false);
    setActive(-1);
  }
  function choose(match: Match) {
    change(match.address, true);
    close();
    field.current?.focus();
    field.current?.setSelectionRange(0, 0);
  }
  useEffect(() => {
    if (selected) document.getElementById(id + '-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active, id, selected?.address]);

  return (
    <div className="stop-input" data-open={open}>
      <label>
        <span>{label}</span>
        <input
          ref={field}
          type="text"
          role="combobox"
          aria-label={label}
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-activedescendant={selected ? id + '-' + active : undefined}
          maxLength={120}
          required
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={close}
          onChange={(e) => {
            change(e.target.value);
            setSearching(!preview);
            setActive(-1);
          }}
          placeholder={label === 'From' ? 'Starting address' : 'Destination address'}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || preview) return;
            if (e.key === 'Escape' && ready) {
              e.preventDefault();
              e.stopPropagation();
              close();
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setSearching(true);
              const count = suggest(value, directory).length;
              if (!count) return;
              setActive(
                e.key === 'ArrowDown' ? (active + 1) % count : active <= 0 ? count - 1 : active - 1,
              );
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (selected || options.length === 1) choose(selected ?? options[0]);
              else {
                close();
                calculate();
              }
            }
          }}
        />
      </label>
      {value && !preview && (
        <button
          className="erase-stop"
          type="button"
          aria-label={'Clear ' + label}
          onClick={() => {
            change('');
            close();
            field.current?.focus();
          }}
        >
          <X />
        </button>
      )}
      {open && (
        <div className="stop-options">
          <ul role="listbox" id={id} aria-label={label + ' suggestions'}>
            {options.map((match, i) => (
              <li
                role="option"
                aria-selected={i === active}
                id={id + '-' + i}
                key={match.address}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(match)}
              >
                <MapPin />
                <span>
                  <strong>{match.title}</strong>
                  <small>{match.detail}</small>
                </span>
              </li>
            ))}
          </ul>
          <div>Niagara Falls · Toronto · Civic addresses</div>
        </div>
      )}
      {ready && !open && (
        <small role="status" className="stop-hint">
          {failed
            ? 'City directory unavailable. Enter the full address.'
            : !directory
              ? 'Looking up Ontario streets…'
              : 'No local match. Enter a full address with city and province.'}
        </small>
      )}
    </div>
  );
}
