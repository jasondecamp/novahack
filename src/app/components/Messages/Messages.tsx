import { useGameSnapshot } from '../../GameContext';
import styles from './Messages.module.scss';

export const Messages = () => {
  const { messages } = useGameSnapshot();

  return (
    <ol className={styles.messages} aria-label='Messages' aria-live='polite'>
      {messages.map((message, index) => (
        <li key={index}>{message}</li>
      ))}
    </ol>
  );
};
