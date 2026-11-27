// Card component
// used for displaying facility info and other content
import './Card.css';

function Card(props) {
  // get props
  const children = props.children;
  const variant = props.variant;
  const padding = props.padding;
  const hoverable = props.hoverable;
  const selected = props.selected;
  const onClick = props.onClick;
  const className = props.className;
  
  // build the CSS class name
  let cardClass = 'card';
  
  // add variant (elevated, outlined, flat, etc)
  if (variant !== null && variant !== undefined) {
    cardClass = cardClass + ' card-' + variant;
  } else {
    cardClass = cardClass + ' card-default';
  }
  
  // add padding size
  if (padding !== null && padding !== undefined) {
    cardClass = cardClass + ' card-padding-' + padding;
  } else {
    cardClass = cardClass + ' card-padding-medium';
  }
  
  // add hover effect if needed
  if (hoverable === true) {
    cardClass = cardClass + ' card-hoverable';
  }
  
  // add selected style
  if (selected === true) {
    cardClass = cardClass + ' card-selected';
  }
  
  // if there's an onClick, make it look clickable
  if (onClick !== null && onClick !== undefined) {
    cardClass = cardClass + ' card-clickable';
  }
  
  // add extra classes
  if (className !== null && className !== undefined) {
    cardClass = cardClass + ' ' + className;
  }

  return (
    <div className={cardClass} onClick={onClick}>
      {children}
    </div>
  );
}

export default Card;
