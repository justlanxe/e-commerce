import * as React from "react";
import { cn } from "../../lib/utils";

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      options,
      placeholder,
      searchable = false,
      searchPlaceholder = "Type to search...",
      emptyMessage = "No options found.",
      value,
      onChange,
      disabled,
      required,
      name,
      id,
      ...props
    },
    ref,
  ) => {
    const selectedValue =
      typeof value === "string" ? value : value == null ? "" : String(value);

    const [isOpen, setIsOpen] = React.useState(false);
    const [searchValue, setSearchValue] = React.useState("");
    const wrapperRef = React.useRef<HTMLDivElement | null>(null);
    const searchInputRef = React.useRef<HTMLInputElement | null>(null);

    const selectedOption = options.find((option) => option.value === selectedValue);
    const filteredOptions = options.filter((option) => {
      const query = searchValue.trim().toLowerCase();
      if (!query) {
        return true;
      }
      const searchableLabel = option.label.toLowerCase();
      const searchableValue = option.value.toLowerCase();
      return searchableLabel.includes(query) || searchableValue.includes(query);
    });

    React.useEffect(() => {
      if (!searchable) {
        return;
      }

      const handleOutsideClick = (event: MouseEvent) => {
        if (!wrapperRef.current) {
          return;
        }
        if (!wrapperRef.current.contains(event.target as Node)) {
          setIsOpen(false);
          setSearchValue("");
        }
      };

      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, [searchable]);

    React.useEffect(() => {
      if (searchable && isOpen) {
        searchInputRef.current?.focus();
      }
    }, [isOpen, searchable]);

    if (!searchable) {
      return (
        <div className="relative w-full">
          <select
            ref={ref}
            id={id}
            name={name}
            required={required}
            disabled={disabled}
            value={selectedValue}
            onChange={onChange}
            className={cn(
              "h-10 w-full appearance-none rounded-md border border-input bg-background px-3 pr-9 text-sm text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              className
            )}
            {...props}
          >
            {placeholder ? (
              <option value="" disabled={required}>
                {placeholder}
              </option>
            ) : null}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </span>
        </div>
      );
    }

    const emitChange = (nextValue: string) => {
      if (!onChange) {
        return;
      }

      const syntheticEvent = {
        target: {
          value: nextValue,
          name,
        },
        currentTarget: {
          value: nextValue,
          name,
        },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;

      onChange(syntheticEvent);
    };

    const handleOptionSelect = (nextValue: string) => {
      emitChange(nextValue);
      setIsOpen(false);
      setSearchValue("");
    };

    return (
      <div ref={wrapperRef} className="relative w-full">
        <select
          ref={ref}
          id={id}
          name={name}
          required={required}
          disabled={disabled}
          value={selectedValue}
          onChange={onChange}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          {...props}
        >
          {placeholder ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (!disabled) {
              setIsOpen((prev) => !prev);
            }
          }}
          className={cn(
            "h-10 w-full rounded-md border border-input bg-background px-3 text-left text-sm text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
        >
          <span className="block truncate pr-6">
            {selectedOption?.label || placeholder || "Select"}
          </span>
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </span>
        </button>

        {isOpen ? (
          <div className="absolute z-50 mt-2 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg">
            <div className="border-b border-border p-2">
              <input
                ref={searchInputRef}
                type="text"
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setIsOpen(false);
                    setSearchValue("");
                  }
                }}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>

            <ul className="max-h-56 overflow-y-auto py-1" role="listbox">
              {filteredOptions.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground">{emptyMessage}</li>
              ) : (
                filteredOptions.map((option) => {
                  const isSelected = option.value === selectedValue;
                  return (
                    <li key={option.value}>
                      <button
                        type="button"
                        onClick={() => handleOptionSelect(option.value)}
                        className={cn(
                          "w-full px-3 py-2 text-left text-sm transition-colors hover:bg-muted",
                          isSelected && "bg-primary/10 text-primary",
                        )}
                      >
                        {option.label}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }
);

Select.displayName = "Select";

export { Select };
export default Select;
