import React, {useLayoutEffect, useRef, useState} from 'react';
import {Text, TextInput} from '@gravity-ui/uikit';
import {integerError} from './formValidation';

export function ValidatedTextInput({controlProps, type = 'text', value, onUpdate, ...props}) {
    const control = useRef(null);
    const [touched, setTouched] = useState(false);
    const numeric = type === 'number';
    const error = numeric
        ? integerError(value, controlProps)
        : controlProps.required && !value.trim()
          ? 'Заполните это поле.'
          : '';
    useLayoutEffect(() => {
        control.current.setCustomValidity(error);
    }, [error]);

    return (
        <TextInput
            {...props}
            controlRef={control}
            type={numeric ? 'text' : type}
            value={value}
            onUpdate={(next) => {
                setTouched(true);
                onUpdate(next);
            }}
            onBlur={() => setTouched(true)}
            validationState={touched && error ? 'invalid' : undefined}
            errorMessage={touched && error && <Text variant="body-1">{error}</Text>}
            controlProps={{
                ...controlProps,
                inputMode: numeric ? 'numeric' : undefined,
                onInvalid(event) {
                    event.preventDefault();
                    setTouched(true);
                    const input = event.currentTarget;
                    if (
                        input.form?.querySelector(
                            'input:invalid, textarea:invalid, select:invalid',
                        ) === input
                    )
                        input.focus();
                },
            }}
        />
    );
}
