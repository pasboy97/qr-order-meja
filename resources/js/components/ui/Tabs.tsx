import { useId, useRef } from 'react';
import type { KeyboardEvent } from 'react';

import { cn } from './cn';

export interface TabItem<T extends string = string> {
    value: T;
    label: string;
}

interface TabsProps<T extends string> {
    items: ReadonlyArray<TabItem<T>>;
    value: T;
    onChange: (value: T) => void;
    label: string;
    className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, label, className }: TabsProps<T>) {
    const id = useId();
    const buttons = useRef<Array<HTMLButtonElement | null>>([]);

    const selectAt = (index: number) => {
        const item = items[index];

        if (!item) {
            return;
        }

        onChange(item.value);
        buttons.current[index]?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const lastIndex = items.length - 1;

        switch (event.key) {
            case 'ArrowRight':
                event.preventDefault();
                selectAt(index === lastIndex ? 0 : index + 1);
                break;
            case 'ArrowLeft':
                event.preventDefault();
                selectAt(index === 0 ? lastIndex : index - 1);
                break;
            case 'Home':
                event.preventDefault();
                selectAt(0);
                break;
            case 'End':
                event.preventDefault();
                selectAt(lastIndex);
                break;
        }
    };

    return (
        <div className={cn('border-b border-line', className)}>
            <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto">
                {items.map((item, index) => {
                    const selected = item.value === value;

                    return (
                        <button
                            key={item.value}
                            ref={(element) => {
                                buttons.current[index] = element;
                            }}
                            type="button"
                            role="tab"
                            id={`${id}-tab-${item.value}`}
                            aria-selected={selected}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => onChange(item.value)}
                            onKeyDown={(event) => handleKeyDown(event, index)}
                            className={cn(
                                '-mb-px inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2',
                                selected
                                    ? 'border-primary-600 text-primary-700'
                                    : 'border-transparent text-muted hover:text-ink',
                            )}
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
