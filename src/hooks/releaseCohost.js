import { COHOST_ENABLED } from '../config/cohostRelease.js'
import { useCohostHost as useFullHost } from './useCohostHost.js'
import { useCohostViewer as useFullViewer } from './useCohostViewer.js'

const noop = () => false
const viewerOff = Object.freeze({status: 'disabled', requestCohost: noop, leaveCohost: noop})
export const useCohostHost = COHOST_ENABLED ? useFullHost : ({viewerRoster}) => ({viewers: viewerRoster, endCohost: noop})
export const useCohostViewer = COHOST_ENABLED ? useFullViewer : () => viewerOff
