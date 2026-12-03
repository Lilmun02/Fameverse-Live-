import React from 'react';
import './viewer-live.css';

// Catch lazy import or rendering failures before React clears the entire live interface.
export class LiveErrorBoundary extends React.Component{
  constructor(props){super(props);this.state={failed:false};}
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(!this.state.failed)return this.props.children;
    return <div className="fv-live-canvas"><div className="fv-live-wait" role="alert"><p>Live could not open. Return to setup and try again.</p><button type="button" onClick={this.props.onExit}>Back</button></div></div>;
  }
}
