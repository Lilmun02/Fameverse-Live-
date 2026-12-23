import React from 'react';
import {createRoot} from 'react-dom/client';
import {CommunityApp} from '../../src/community.jsx';
import {client,user} from './live-end-mock.jsx';
import '../../src/style.css';
createRoot(document.getElementById('root')).render(<CommunityApp client={client} user={user}/>);
