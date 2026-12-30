import { PRIVILEGE_GROUPS } from '../constants/privileges.js';
import * as settings from '../services/settingsService.js';

export const show = async (_req, res) => res.json(await settings.getSettings());
export const save = async (req, res) => res.json(await settings.saveSetting(req.params.name, req.body, req.user.name));
export const showSla = async (req, res) => res.json(await settings.describeSla(settings.assertCategory(req.params.category)));
export const saveSla = async (req, res) => res.json(await settings.saveSla(settings.assertCategory(req.params.category), req.body));
export const privileges = (_req, res) => res.json(PRIVILEGE_GROUPS);
