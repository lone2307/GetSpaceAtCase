// Button component
// we use this everywhere so buttons look consistent
import './Button.css';

function Button(props) {
  // get all the props
  const children = props.children;
  const variant = props.variant;
  const size = props.size;
  const fullWidth = props.fullWidth;
  const disabled = props.disabled;
  const type = props.type;
  const onClick = props.onClick;
  const className = props.className;
  
  // start building the CSS class
  let buttonClass = 'btn';
  
  // add variant style (primary, secondary, etc)
  if (variant !== null && variant !== undefined) {
    buttonClass = buttonClass + ' btn-' + variant;
  } else {
    // default to primary
    buttonClass = buttonClass + ' btn-primary';
  }
  
  // add size class
  if (size !== null && size !== undefined) {
    buttonClass = buttonClass + ' btn-' + size;
  } else {
    // default to medium
    buttonClass = buttonClass + ' btn-medium';
  }
  
  // make it full width if needed
  if (fullWidth === true) {
    buttonClass = buttonClass + ' btn-full';
  }
  
  // add any extra classes passed in
  if (className !== null && className !== undefined) {
    buttonClass = buttonClass + ' ' + className;
  }

  // figure out button type
  let buttonType = 'button';
  if (type !== null && type !== undefined) {
    buttonType = type;
  }

  return (
    <button
      type={buttonType}
      className={buttonClass}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default Button;
