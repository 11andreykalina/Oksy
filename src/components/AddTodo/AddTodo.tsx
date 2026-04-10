import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import * as S from './AddTodo.styles';
import type { AppDispatch } from '../../store';
import { addTodo } from '../../store/todoSlice';

const AddTodo: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [text, setText  ] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!text.trim()) {
      setError('Поле не может быть пустым');
      return;
    }
      
    await dispatch(addTodo(text.trim()));
    setError('');
    setText('');
  };

  return (
    <S.Form onSubmit={handleSubmit}>
      <S.InputWrapper>
        <S.Input
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(''); //нихуя не ввоят ошибка принимается
          }}
          placeholder="Введите новую задачу..."
          $hasError={!!error}
        />
        <S.AddButton type="submit" disabled={!text.trim()}>
          Добавить
        </S.AddButton>
      </S.InputWrapper>
      {error && <S.ErrorMessage>{error}</S.ErrorMessage>}
    </S.Form>
  );
};

export default AddTodo;