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
        <div className={cn('rounded-xl bg-gray-100 p-1', className)}>
            <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto no-scrollbar">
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
                                'inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                selected
                                    ? 'bg-white text-brand-700 shadow-sm'
                                    : 'text-gray-600 hover:bg-white/60 hover:text-gray-900',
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
