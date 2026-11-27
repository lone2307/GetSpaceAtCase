// Modal popup component
// shows content in a popup window
import { useEffect } from 'react';
import './Modal.css';

function Modal(props) {
  const isOpen = props.isOpen;
  const onClose = props.onClose;
  const title = props.title;
  const children = props.children;
  const size = props.size;

  // handle escape key to close modal
  useEffect(() => {
    // function that runs when a key is pressed
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        console.log('Escape pressed, closing modal');
        onClose();
      }
    }
    
    // only add listener if modal is open
    if (isOpen === true) {
      document.addEventListener('keydown', handleKeyDown);
      // prevent page from scrolling when modal is open
      document.body.style.overflow = 'hidden';
    }
    
    // cleanup function - runs when component unmounts or isOpen changes
    return function() {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  // don't render anything if modal is closed
  if (isOpen === false || isOpen === null || isOpen === undefined) {
    return null;
  }

  // close modal when clicking the dark overlay (but not the modal itself)
  function handleOverlayClick(event) {
    // only close if they clicked the overlay, not something inside the modal
    if (event.target === event.currentTarget) {
      onClose();
    }
  }

  // determine the size class
  let sizeClass = 'modal-medium'; // default
  if (size === 'small') {
    sizeClass = 'modal-small';
  } else if (size === 'large') {
    sizeClass = 'modal-large';
  }

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className={'modal ' + sizeClass}>
        {/* header with title and close button */}
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>
        {/* the actual content */}
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  );
}

export default Modal;
