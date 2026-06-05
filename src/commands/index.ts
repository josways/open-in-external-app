import open from './open';
import openMultiple from './openMultiple';
import setDefaultEditor from './setDefaultEditor';

const commands: CommandModule[] = [open, openMultiple, setDefaultEditor];
commands.forEach((command) => {
    command.identifier = `openInExternalApp.${command.identifier}`;
});

export default commands;
