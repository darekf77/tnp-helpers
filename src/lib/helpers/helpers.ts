//#region imports
import type { ChildProcess } from 'child_process';

import type { BuildOptions } from 'esbuild';
import type { CopyOptionsSync } from 'fs-extra';
import {
  BaselineSiteJoinprefix,
  glob,
  isElevated as isElevatedCore,
  spawn,
  UtilsExecProc,
  UtilsFilesFoldersSync,
} from 'tnp-core/src';
import { os } from 'tnp-core/src';
import { Utils, UtilsNetwork } from 'tnp-core/src';
import { CLI } from 'tnp-core/src';
import { CoreModels } from 'tnp-core/src';
import { config } from 'tnp-core/src';
import {
  _,
  path,
  rimraf,
  fse,
  child_process,
  crossPlatformPath,
  dateformat,
} from 'tnp-core/src';
import { UtilsOs, UtilsTerminal } from 'tnp-core/src';
import { Helpers } from 'tnp-core/src';
import { CLASS } from 'typescript-class-helpers/src';

import { BaseProject } from '../base/classes/base-project';
import { UtilsQuickFixes } from '../utils';
import { UtilsTypescript } from '../utils-typescript'; // @esmRemove
import { UtilsVSCode } from '../utils-vscode';
import { UtilsGit } from '../utils-git';
export { Helpers } from 'tnp-core/src';
//#endregion

//#region models
export interface GetRecrusiveFilesFromOptions {}
//#endregion

export namespace HelpersTaon {
  //#region cli tools
  export namespace cliTool {
    export const resolveItemsFromArgsBegin = <T = any>(
      argumentsCommands: string | string[],
      argsResolveFunc: (currentArg: string, restOfArgs: string) => T,
      limit = Number.POSITIVE_INFINITY,
    ): {
      /**
       * arr of resolve things
       */
      allResolved: T[];
      /**
       * command cleared
       */
      clearedCommand: string;
    } => {
      let tmpArgumentsCommands = argumentsCommands;
      const allResolved = [] as T[];
      if (_.isString(tmpArgumentsCommands)) {
        tmpArgumentsCommands = (tmpArgumentsCommands || '').trim().split(' ');
      }
      let clearedCommand = tmpArgumentsCommands || [];
      if (_.isArray(clearedCommand) && clearedCommand.length > 0) {
        while (true) {
          if (clearedCommand.length === 0) {
            break;
          }
          const argToCheckIfIsSomething = clearedCommand.shift();
          const resolvedSomething = argsResolveFunc(
            argToCheckIfIsSomething,
            clearedCommand.join(' '),
          );
          if (!_.isNil(resolvedSomething)) {
            allResolved.push(resolvedSomething);
            if (allResolved.length === limit) {
              break;
            }
            continue;
          }
          clearedCommand.unshift(argToCheckIfIsSomething);
          break;
        }
      } else {
        clearedCommand = [];
      }
      return { allResolved, clearedCommand: clearedCommand.join(' ') };
    };
    export const resolveItemFromArgsBegin = <T = any>(
      argumentsCommands: string | string[],
      argsResolveFunc: (currentArg: string, restOfArgs: string) => T,
    ): {
      /**
       * resolve thing
       */
      resolved: T;
      /**
       * command cleared
       */
      clearedCommand: string;
    } => {
      const { allResolved, clearedCommand } =
        HelpersTaon.cliTool.resolveItemsFromArgsBegin(
          argumentsCommands,
          argsResolveFunc,
          1,
        );
      return { resolved: _.first(allResolved), clearedCommand };
    };
    export const cleanCommand = <T = any>(
      command: string | string[],
      minimistOption: T,
    ): string => {
      const isArray = _.isArray(command);
      if (isArray) {
        command = (command as string[]).join(' ');
      }
      command = command as string;
      minimistOption = _.cloneDeep(minimistOption);
      delete minimistOption['_'];
      delete minimistOption['>'];
      if (!_.isString(command)) {
        command = '';
      }
      _.keys(minimistOption).forEach(paramName => {
        let value = minimistOption[paramName] as string[];
        if (!_.isArray(value)) {
          value = [value];
        }
        value
          .map(v => v.toString())
          .forEach(v => {
            [paramName, _.kebabCase(paramName), _.camelCase(paramName)].forEach(
              p => {
                command = (command as string)
                  .replace(new RegExp(`\\-\\-${p}\\=${v}`, 'g'), '')
                  .replace(new RegExp(`\\-\\-${p}\\ *${v}`, 'g'), '')
                  .replace(new RegExp(`\\-\\-${p}`, 'g'), '');
              },
            );
          });
      });
      return command.trim() as string;
    };
    export const getPramsFromArgs = <T = any>(args: string | string[]): T => {
      //#region @backendFunc
      if (_.isArray(args)) {
        args = HelpersTaon.cliTool
          .fixUnexpectedCommandCharacters(args.join(' '))
          .split(' ');
      }
      if (_.isString(args)) {
        args = HelpersTaon.cliTool
          .fixUnexpectedCommandCharacters(args)
          .split(' ');
      }
      const obj = require('minimist')(args || []) as any;
      Object.keys(obj).forEach(key => {
        const v = obj[key];
        if (v === 'true') {
          obj[key] = true;
        }
        if (v === 'false') {
          obj[key] = false;
        }
      });
      return (_.isObject(obj) ? obj : {}) as T;
      //#endregion
    };
    export const fixUnexpectedCommandCharacters = (command: string): string => {
      command = (command || '').trim();
      if (/^\"/.test(command) && /\"$/.test(command)) {
        command = command.replace(/^\"/, '').replace(/\"$/, '');
      }
      if (/^\'/.test(command) && /\'$/.test(command)) {
        command = command.replace(/^\'/, '').replace(/\'$/, '');
      }
      return command.trim();
    };
    export const match = ({
      functionOrClassName,
      restOfArgs,
      argsReplacements,
      classMethodsNames = [],
    }: {
      functionOrClassName: string;
      restOfArgs: string[];
      classMethodsNames?: string[];
      argsReplacements?: object;
    }): {
      isMatch: boolean;
      restOfArgs: string[];
      methodNameToCall?: string;
    } => {
      const simplifiedCmd = (
        commandStringOrClass: string | Function,
        shortVersion = false,
      ) => {
        if (_.isFunction(commandStringOrClass)) {
          commandStringOrClass = CLASS.getName(commandStringOrClass);
        }
        if (!commandStringOrClass) {
          commandStringOrClass = '';
        }
        commandStringOrClass = _.kebabCase(commandStringOrClass as string)
          .replace(/\$/g, '')
          .replace(/\-/g, '')
          .replace(/\:/g, '')
          .replace(/\_/g, '')
          .toLowerCase();
        if (shortVersion) {
          const shortKey = Object.keys(argsReplacements).find(key => {
            const v = simplifiedCmd(argsReplacements[key]);
            return v.trim() === (commandStringOrClass as string).trim();
          });
          return shortKey;
        }
        return commandStringOrClass;
      };
      let isMatch = false;
      let methodNameToCall: string;
      let counter = 0;
      isMatch = !_.isUndefined(
        [_.first(restOfArgs)]
          .filter(a => !a.startsWith('--')) // TODO fix this also for other special paramters
          .find((argumentCommand, i) => {
            if (++counter > 2) {
              // console.log(`counter NOT OK ${argumentCommand}`)
              return void 0;
            }
            // console.log(`counter ok for ${argumentCommand}`)
            const nameInKC = simplifiedCmd(functionOrClassName);
            const argInKC = simplifiedCmd(argumentCommand);
            let condition = nameInKC === argInKC;
            // console.log({ condition, nameInKC, argInKC, functionOrClassName })
            if (condition) {
              restOfArgs = _.slice(restOfArgs, i + 1, restOfArgs.length);
            } else {
              for (let index = 0; index < classMethodsNames.length; index++) {
                const classMethod = classMethodsNames[index];
                const nameMethodInKC = simplifiedCmd(nameInKC + classMethod);
                const conditionFunParam = nameMethodInKC === argInKC;
                // if (classMethod === 'pfix') {
                //   console.log({ conditionFunParam: condition, classMethod, argInKC, nameMethodInKC, functionOrClassName })
                // }
                if (conditionFunParam) {
                  restOfArgs = _.slice(restOfArgs, i + 1, restOfArgs.length);
                  methodNameToCall = classMethod;
                  return true;
                }
              }
            }
            return condition;
          }),
      );
      return { isMatch, restOfArgs, methodNameToCall };
    };
    export const globalArgumentsParserTnp = (
      argsv: string[],
      ProjectClass: Partial<typeof BaseProject>,
    ) => {
      //#region @backendFunc
      Helpers.log(
        `[${config.frameworkName}] Fixing global arguments started...`,
      );
      let options = require('minimist')(argsv);
      const toCheck = {
        taonNonInteractive: void 0,
        findNearestProject: void 0,
        findNearestProjectWithGitRoot: void 0,
        findNearestProjectType: void 0,
        findNearestProjectTypeWithGitRoot: void 0,
        cwd: void 0,
      };
      Object.keys(toCheck).forEach(key => {
        toCheck[key] = options[key];
      });
      options = _.cloneDeep(toCheck);
      let {
        taonNonInteractive,
        findNearestProject,
        findNearestProjectWithGitRoot,
        findNearestProjectType,
        findNearestProjectTypeWithGitRoot,
        cwd,
      } = options;
      Object.keys(options)
        .filter(key => key.startsWith('tnp'))
        .forEach(key => {
          options[key] = !!options[key];
          global[key] = options[key];
          // Helpers.log(`[start.backend] assigned to global: ${key}:${global[key]}`)
        });
      if (global['tnpNoColorsMode']) {
        CLI.chalk.level = 0;
      }
      let cwdFromArgs = cwd;
      const findProjectWithGitRoot =
        !!findNearestProjectWithGitRoot || !!findNearestProjectTypeWithGitRoot;
      if (_.isBoolean(findNearestProjectType)) {
        Helpers.error(
          `argument --findNearestProjectType ` +
            `needs to be library type:\n ${CoreModels.BaseProjectTypeArr.join(', ')}`,
          false,
          true,
        );
      }
      if (_.isBoolean(findNearestProjectTypeWithGitRoot)) {
        Helpers.error(
          `argument --findNearestProjectTypeWithGitRoot ` +
            `needs to be library standalone or container project`,
          false,
          true,
        );
      }
      if (!!findNearestProjectWithGitRoot) {
        findNearestProject = findNearestProjectWithGitRoot;
      }
      if (_.isString(findNearestProjectTypeWithGitRoot)) {
        findNearestProjectType = findNearestProjectTypeWithGitRoot;
      }
      if (_.isString(cwdFromArgs)) {
        if (findNearestProject || _.isString(findNearestProjectType)) {
          // Helpers.log('look for nearest')
          var nearest = ProjectClass.ins.nearestTo(cwdFromArgs, {
            type: findNearestProjectType,
            findGitRoot: findProjectWithGitRoot,
          });
          if (!nearest) {
            Helpers.error(
              `Not able to find neerest project for arguments: [\n ${argsv.join(',\n')}\n]`,
              false,
              true,
            );
          }
        }
        if (nearest) {
          cwdFromArgs = nearest.location;
        }
        if (
          fse.existsSync(cwdFromArgs) &&
          !fse.lstatSync(cwdFromArgs).isDirectory()
        ) {
          cwdFromArgs = path.dirname(cwdFromArgs);
        }
        if (
          fse.existsSync(cwdFromArgs) &&
          fse.lstatSync(cwdFromArgs).isDirectory()
        ) {
          process.chdir(cwdFromArgs);
        } else {
          Helpers.error(
            `[${config.frameworkName}] Incorrect --cwd argument ` +
              `for args: [\n ${argsv.join(',\n')}\n]`,
            false,
            true,
          );
        }
      }
      argsv = HelpersTaon.cliTool.removeArg('findNearestProjectType', argsv);
      // process.exit(0)
      Object.keys(toCheck).forEach(argName => {
        argsv = HelpersTaon.cliTool.removeArg(argName, argsv);
      });
      // Object
      //   .keys(global)
      //   .filter(key => key.startsWith('tnp'))
      //   .forEach(key => {
      //     Helpers.log(`globa.${key} = ${global[key]}`)
      //   })
      // Helpers.log('after remove', argsv)
      // process.exit(0)
      Helpers.log(`Fixing global arguments finish.`);
      return argsv.join(' ');
      //#endregion
    };
    export const removeArg = (
      argumentToRemove: string,
      commandWithArgs: string[] | string,
    ): string[] => {
      let argsv = Array.isArray(commandWithArgs)
        ? commandWithArgs
        : commandWithArgs.split(' ');
      argsv = argsv
        .filter((f, i) => {
          const regexString = `^\\-\\-(${argumentToRemove}$|${argumentToRemove}\\=)+`;
          if (new RegExp(regexString).test(f)) {
            const nextParam = argsv[i + 1];
            if (nextParam && !nextParam.startsWith(`--`)) {
              argsv[i + 1] = '';
            }
            return false;
          }
          return true;
        })
        .filter(f => !!f);
      return argsv;
    };
    export const removeArgsFromCommand = (
      commadWithArgs: string,
      argsToClear: string[],
    ) => {
      //#region @backendFunc
      const argsObj = require('minimist')(commadWithArgs.split(' '));
      // console.log({ argsObj, argv: process.argv });
      for (let index = 0; index < argsToClear.length; index++) {
        const element = argsToClear[index];
        const value = argsObj[element];
        const replaceForV = v => {
          if (!v) {
            v = '';
          }
          v = `${v}`;
          commadWithArgs = commadWithArgs.replace(
            new RegExp(
              `\\-+${Utils.escapeStringForRegEx(element)}\\s*${Utils.escapeStringForRegEx(v)}`,
              'g',
            ),
            '',
          );
          commadWithArgs = commadWithArgs.replace(
            new RegExp(
              `\\-+${Utils.escapeStringForRegEx(element)}\\=${Utils.escapeStringForRegEx(v)}`,
              'g',
            ),
            '',
          );
        };
        if (_.isArray(value)) {
          for (let index = 0; index < value.length; index++) {
            replaceForV(value[index]);
          }
        } else {
          replaceForV(value);
        }
        commadWithArgs = commadWithArgs.replace(`--${element} true`, '');
        commadWithArgs = commadWithArgs.replace(`--${element} false`, '');
        commadWithArgs = commadWithArgs.replace(`--${element}=true`, '');
        commadWithArgs = commadWithArgs.replace(`--${element}=false`, '');
        commadWithArgs = commadWithArgs.replace(`--${element}`, '');
        commadWithArgs = commadWithArgs.replace(`-${element}`, '');
      }
      return commadWithArgs;
      //#endregion
    };
  }
  //#endregion

  //#region console gui
  export namespace consoleGui {
    export namespace question {
      export const yesNo = async (questionMessage: string) => {
        return await Helpers.questionYesNo(questionMessage);
      };
    }

    export const select = async <T = string>(
      questionMessage: string,
      choices:
        | {
            name: string;
            value: T;
          }[]
        | {
            [choice: string]: {
              name: string;
            };
          },
      autocomplete?: boolean,
    ): Promise<T> => {
      if (autocomplete) {
        return (await HelpersTaon.selectChoicesAsk(
          questionMessage,
          choices,
        )) as T;
      }
      return (await HelpersTaon.list(questionMessage, choices)) as T;
    };
    export const multiselect = async (
      questionMessage: string,
      choices: {
        name: string;
        value: string;
      }[],
      autocomplete?: boolean,
      selected?: {
        name: string;
        value: string;
      }[],
    ) => {
      return UtilsTerminal.multiselect({
        autocomplete,
        choices,
        question: questionMessage,
        defaultSelected: (selected || []).map(s => s.value),
      });
    };
    export const wait = async (howManySecondsWait: number) => {
      await Helpers.wait(howManySecondsWait);
    };
    export const pressAnyKey = async (
      message = 'Press enter to continue..',
    ) => {
      await HelpersTaon.pressKeyAndContinue(message);
    };
  }
  //#endregion

  //#region process
  export const restartApplicationItself = (nameOfApp: string) => {
    //#region @backendFunc
    Helpers.log(`Restarting ${nameOfApp}`);
    return new Promise(() => {
      setTimeout(function () {
        process.on('exit', function () {
          spawn(process.argv.shift(), [...process.argv, '--restarting'], {
            cwd: crossPlatformPath(process.cwd()),
            detached: true,
            stdio: 'inherit',
          });
        });
        process.exit();
      }, 5000);
    });
    //#endregion
  };
  //#region os is mac os
  export const osIsMacOs = (versino: 'big-sur' | 'catalina') => {
    //#region @backendFunc
    if (versino == 'big-sur') {
      return os.release().startsWith('20.');
    }
    if (versino == 'catalina') {
      return os.release().startsWith('19.');
    }
    // TODO other oses
    //#endregion
  };
  //#endregion
  //#region generated file wrap
  export const generatedFileWrap = (content: string) => {
    //#region @backendFunc
    return `${content}
  // [${config.frameworkName}] GENERATED CONTENT FOR BACKEND VERSION
  // [${config.frameworkName}] GENERATED CONTENT FOR BACKEND VERSION
          `.trim();
    //#endregion
  };
  //#endregion
  //#region change cwd wrapper
  export const changeCwdWrapper = async (
    dir: string,
    functionToExecure: Function,
  ) => {
    //#region @backendFunc
    const currentCwd = crossPlatformPath(process.cwd());
    HelpersTaon.changeCwd(dir);
    // Log.disableLogs(logLevel);
    await Helpers.runSyncOrAsync({ functionFn: functionToExecure });
    // Log.enableLogs();
    HelpersTaon.changeCwd(currentCwd);
    //#endregion
  };
  //#endregion
  //#region change cwd
  export const changeCwd = (dir?: string) => {
    //#region @backendFunc
    if (!dir) {
      return;
    }
    HelpersTaon.goToDir(dir);
    //#endregion
  };
  //#endregion
  //#region go to dir
  export const goToDir = (dir = '..') => {
    //#region @backendFunc
    const previous = crossPlatformPath(process.cwd());
    try {
      dir = path.isAbsolute(dir)
        ? dir
        : crossPlatformPath(
            path.resolve(path.join(crossPlatformPath(process.cwd()), dir)),
          );
      if (path.basename(dir) === config.folder.external) {
        const belowExternal = path.resolve(path.join(dir, '..'));
        const classProject = CLASS.getBy('Project') as typeof BaseProject;
        if (
          fse.existsSync(belowExternal) &&
          !!classProject.ins.From(belowExternal)
        ) {
          dir = belowExternal;
        }
      }
      process.chdir(dir);
    } catch (err) {
      goToDir(previous);
      return false;
    }
    return true;
    //#endregion
  };
  //#endregion
  //#region press key or wait
  export const pressKeyOrWait = async (
    message = 'Press enter try again',
    printWaitMessages = 0,
  ) => {
    //#region @backendFunc
    if (_.isNumber(printWaitMessages) && printWaitMessages > 0) {
      Helpers.log(`Please wait (${printWaitMessages}) seconds`);
      await HelpersTaon.pressKeyOrWait(message, printWaitMessages - 1);
      return;
    }
    return new Promise(resovle => {
      Helpers.log(message);
      process.stdin.once('data', function () {
        resovle(void 0);
      });
    });
    //#endregion
  };
  //#endregion
  //#region press key and continue
  export const pressKeyAndContinue = (
    message = 'Press enter to continue..',
  ) => {
    //#region @backendFunc
    return UtilsTerminal.pressAnyKey({ message });
    //#endregion
  };
  //#endregion
  //#region list
  export const list = async <T = any>(
    question: string,
    choices:
      | {
          name: string;
          value: T;
        }[]
      | {
          [choice: string]: {
            name: string;
          };
        },
  ) => {
    //#region @backendFunc
    if (!_.isArray(choices) && _.isObject(choices)) {
      choices = Object.keys(choices)
        .map(key => {
          return {
            name: choices[key].name,
            value: key,
          };
        })
        .reduce((a, b) => a.concat(b), []);
    }
    const inquirer = await import('inquirer');
    const res = (await inquirer.prompt({
      type: 'list',
      name: 'value',
      message: question,
      choices,
      pageSize: 10,
      loop: true,
    } as any)) as any;
    return res.value as T;
    //#endregion
  };
  //#endregion
  //#region multiple choices ask
  export const multipleChoicesAsk = (
    question: string,
    choices: {
      name: string;
      value: string;
    }[],
    autocomplete: boolean = false,
    selected?: {
      name: string;
      value: string;
    }[],
  ): Promise<string[]> => {
    //#region @backendFunc
    return UtilsTerminal.multiselect({
      question,
      choices,
      autocomplete,
      defaultSelected: (selected || []).map(s => s.value),
    });
    //#endregion
  };
  //#endregion
  //#region input
  export const input = async (options: {
    defaultValue?: string;
    question: string;
    // required?: boolean;
    validate?: (value: string) => boolean;
  }): Promise<string> => {
    //#region @backendFunc
    return await UtilsTerminal.input(options);
    //#endregion
  };
  //#endregion
  //#region select choices ask
  export const selectChoicesAsk = async <T = any>(
    question: string,
    choices:
      | {
          name: string;
          value: T;
        }[]
      | {
          [choice: string]: {
            name: string;
          };
        },
  ): Promise<T> => {
    //#region @backendFunc
    // console.log({ choices })
    // HelpersTaon.pressKeyAndContinue()
    if (!_.isArray(choices) && _.isObject(choices)) {
      choices = Object.keys(choices)
        .map(key => {
          return {
            name: choices[key].name,
            value: key,
          };
        })
        .reduce((a, b) => a.concat(b), []);
    }
    const { AutoComplete } = require('enquirer');
    const prompt = new AutoComplete({
      name: 'value',
      message: question,
      limit: 10,
      multiple: false,
      autocomplete: false,
      choices,
      hint: '- Space to select. Return to submit',
      footer() {
        return CLI.chalk.green('(Scroll up and down to reveal more choices)');
      },
    });
    const res = await prompt.run();
    return res;
    //#endregion
  };
  //#endregion
  //#region autocomplete ask
  export const autocompleteAsk = async <T = any>(
    question: string,
    choices: {
      name: string;
      value: T;
    }[],
    pageSize = 10,
  ): Promise<T> => {
    //#region @backendFunc
    const source = (__, input) => {
      input = input || '';
      return new Promise(resolve => {
        const fuzzy = require('fuzzy');
        const fuzzyResult = fuzzy.filter(
          input,
          choices.map(f => f.name),
        );
        resolve(
          fuzzyResult.map(el => {
            return {
              name: el.original,
              value: choices.find(c => c.name === el.original).value,
            };
          }),
        );
      });
    };
    const inquirer = await import('inquirer');
    const inquirerAutocomplete = await import('inquirer-autocomplete-prompt');
    inquirer.registerPrompt('autocomplete', inquirerAutocomplete);
    const res: {
      command: T;
    } = (await inquirer.prompt({
      type: 'autocomplete',
      name: 'command',
      pageSize,
      source,
      message: question,
      choices,
    } as any)) as any;
    return res.command;
    //#endregion
  };
  //#endregion
  //#region get working dir of process
  export const getWorkingDirOfProcess = (PID: number) => {
    //#region @backendFunc
    try {
      const cwd = child_process
        .execSync(`lsof -p ${PID} | awk '$4=="cwd" {print $9}'`)
        .toString()
        .trim();
      return cwd;
    } catch (e) {
      Helpers.error(e);
    }
    //#endregion
  };
  //#endregion
  //#region output to v scode
  export const outputToVScode = (
    data:
      | {
          label: string;
          option: string;
        }[]
      | string,
    disableEncode = false,
  ) => {
    //#region @backendFunc
    if (_.isObject(data)) {
      data = JSON.stringify(data);
    }
    if (disableEncode) {
      console.log(data);
    } else {
      console.log(encodeURIComponent(data as any));
    }
    //#endregion
  };
  //#endregion
  //#region action wrapper
  export const actionWrapper = async (
    fn: () => void,
    taskName: string = 'Task',
  ) => {
    //#region @backendFunc
    const currentDate = () => {
      return `[${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}]`;
    };
    // global.spinner && global.spinner.start()
    Helpers.taskStarted(`${currentDate()} "${taskName}" Started..`);
    await Helpers.runSyncOrAsync({ functionFn: fn });
    Helpers.taskDone(`${currentDate()} "${taskName}" Done`);
    // global.spinner && global.spinner.stop()
    //#endregion
  };
  //#endregion
  //#region terminal line
  export const terminalLine = () => {
    //#region @backendFunc
    return _.times(process.stdout.columns, () => '-').join('');
    //#endregion
  };
  //#endregion
  //#region kill all node except current process
  export const killAllNodeExceptCurrentProcess = () => {
    //#region @backendFunc
    return new Promise<void>((resolve, reject) => {
      // Get the current process ID
      const currentProcessId = process.pid;
      // Command to list all Node.js processes
      const listProcessesCommand =
        process.platform === 'win32'
          ? 'tasklist /fi "imagename eq node.exe" /fo csv'
          : 'ps -A -o pid,command | grep node';
      // Execute the command to list processes
      child_process.exec(
        listProcessesCommand,
        { shell: process.platform === 'win32' ? 'cmd.exe' : void 0 },
        (error, stdout, stderr) => {
          if (error) {
            reject(
              new Error(
                `Error occurred while listing processes: ${error.message}`,
              ),
            );
            return;
          }
          if (stderr) {
            reject(
              new Error(`Error occurred while listing processes: ${stderr}`),
            );
            return;
          }
          // Split the output into lines and filter out non-node processes
          const processes = stdout
            .split('\n')
            .map(line => line.trim())
            .filter(
              line =>
                line.includes('node') &&
                !line.includes('grep') &&
                !line.includes('tasklist'),
            );
          // Extract the process IDs
          const processIds = processes.map(line =>
            parseInt(line.split(',')[1]),
          );
          // Filter out the current process ID
          const processesToKill = processIds
            .filter(id => id !== currentProcessId)
            .filter(f => !!f);
          // If there are no processes to kill, resolve immediately
          if (processesToKill.length === 0) {
            resolve();
            return;
          }
          // Kill the processes
          let numProcessesKilled = 0;
          processesToKill.forEach(id => {
            const killCommand =
              process.platform === 'win32'
                ? `taskkill /pid ${id} /f`
                : `kill ${id}`;
            child_process.exec(killCommand, error => {
              if (error) {
                console.error(
                  `Error occurred while killing process ${id}:`,
                  error,
                );
              } else {
                console.log(`Successfully killed process ${id}`);
              }
              numProcessesKilled++;
              if (numProcessesKilled === processesToKill.length) {
                resolve();
              }
            });
          });
        },
      );
    });
    //#endregion
  };
  //#endregion
  //#region kill all node
  export const killAllNode = () => {
    //#region @backendFunc
    Helpers.info('Killing all node processes...');
    try {
      if (process.platform === 'win32') {
        Helpers.run(`taskkill /f /im node.exe`, {
          output: false,
          silence: true,
        }).sync();
      } else {
        Helpers.run(`fkill -f node`, { output: false, silence: true }).sync();
      }
    } catch (error) {
      Helpers.error(
        `[${config.frameworkName}] not able to kill all node processes`,
        false,
        true,
      );
    }
    Helpers.info('DONE KILL ALL NODE PROCESSES');
    //#endregion
  };
  //#endregion
  //#region format path
  export const formatPath = (pathToFileOrFolder: string) => {
    //#region @backendFunc
    if (!_.isString(pathToFileOrFolder)) {
      return `\n< provided path is not string: ${pathToFileOrFolder} >\n`;
    }
    if (!path.isAbsolute(pathToFileOrFolder)) {
      return `\n
${HelpersTaon.terminalLine()}
relativePath: ${pathToFileOrFolder}
${HelpersTaon.terminalLine()}\n`;
    }
    if (!fse.existsSync(pathToFileOrFolder)) {
      return `\n
${HelpersTaon.terminalLine()}
< provided path does not exist: ${pathToFileOrFolder} >
${HelpersTaon.terminalLine()}\n`;
    }
    const isDirectory = fse.lstatSync(pathToFileOrFolder).isDirectory();
    return `
${HelpersTaon.terminalLine()}
<-- ${isDirectory ? 'Path to directory' : 'Path to file'}: -->
${
  isDirectory
    ? pathToFileOrFolder
        .split('/')
        .map(c => `/${c}`)
        .join('')
        .replace(/^\//, '')
    : path.dirname(
        pathToFileOrFolder
          .split('/')
          .map(c => `/${c}`)
          .join('')
          .replace(/^\//, ''),
      ) +
      '\n/' +
      CLI.chalk.bold(path.basename(pathToFileOrFolder))
}
${HelpersTaon.terminalLine()}\n`;
    //#endregion
  };
  //#endregion
  //#region prepare watch command
  export const prepareWatchCommand = cmd => {
    //#region @backendFunc
    return os.platform() === 'win32' ? `"${cmd}"` : `'${cmd}'`;
    //#endregion
  };
  //#endregion
  //#region get string from
  export const getStringFrom = (
    command: string,
    descriptionOfCommand?: string,
  ) => {
    //#region @backendFunc
    try {
      const res = Helpers.run(command, { output: false }).sync().toString();
      return res;
    } catch (error) {
      Helpers.warn(
        `Not able to get string from "${descriptionOfCommand ? descriptionOfCommand : command}"`,
      );
      return void 0;
    }
    //#endregion
  };
  //#endregion
  //#region wait for messege in stdout
  export const waitForMessegeInStdout = (
    proc: ChildProcess,
    message: string,
  ) => {
    //#region @backendFunc
    return new Promise((resolve, reject) => {
      let resolved = false;
      proc.stdout.on('data', data => {
        // console.log(`
        // [waitForMessegeInStdout] data: ${data}
        // [waitForMessegeInStdout] data typeof: ${typeof data}
        // `);
        if (_.isObject(data) && _.isFunction(data.toString)) {
          data = data.toString();
        }
        if (_.isString(data) && data.search(message) !== -1) {
          resolved = true;
          resolve(void 0);
        }
      });
      proc.once('exit', () => {
        // console.log(`
        // [waitForMessegeInStdout] exit: ${code}
        // `);
        if (!resolved) {
          reject();
        }
      });
    });
    //#endregion
  };
  //#endregion

  //#endregion

  //#region arrays
  export namespace arrays {
    export const from = (s: string | string[]): string[] => {
      if (_.isArray(s)) {
        return s;
      }
      if (_.isString(s)) {
        return s.split(' ');
      }
    };
    export const second = arr => {
      if (!Array.isArray(arr) || arr.length < 2) {
        return void 0;
      }
      return arr[1];
    };
    export const arrayMoveElementBefore = <T = any>(
      arr: any[],
      a: any,
      b: any,
      prop?: keyof T,
    ) => {
      let indexA = prop
        ? arr.findIndex(elem => elem[prop] === a[prop])
        : arr.indexOf(a);
      _.pullAt(arr, indexA);
      let indexB = prop
        ? arr.findIndex(elem => elem[prop] === b[prop])
        : arr.indexOf(b);
      if (indexB === 0) {
        arr.unshift(a);
      } else {
        arr.splice(indexB - 1, 0, a);
      }
      return arr;
    };
    export const arrayMoveElementAfterB = <T = any>(
      arr: any[],
      a: any,
      b: any,
      prop?: keyof T,
    ) => {
      let indexA = prop
        ? arr.findIndex(elem => elem[prop] === a[prop])
        : arr.indexOf(a);
      _.pullAt(arr, indexA);
      let indexB = prop
        ? arr.findIndex(elem => elem[prop] === b[prop])
        : arr.indexOf(b);
      if (indexB === arr.length - 1) {
        arr.push(a);
      } else {
        arr.splice(indexB + 1, 0, a);
      }
      return arr;
    };
    export const moveObjectBefore = <T = any>(
      array: T[],
      target: T,
      before: T,
    ): T[] => {
      const newArray = [...array];
      const targetIndex = newArray.findIndex(item => item === target);
      const beforeIndex = newArray.findIndex(item => item === before);
      if (targetIndex === -1 || beforeIndex === -1) {
        // Handle the case when either the target or before object is not found in the array
        console.error('Target or Before object not found in the array');
        return newArray;
      }
      // Remove the target object from its current position
      newArray.splice(targetIndex, 1);
      // Insert the target object before the before object
      newArray.splice(beforeIndex, 0, target);
      return newArray;
    };
    export const moveObjectAfter = <T = any>(
      array: T[],
      target: T,
      after: T,
    ): T[] => {
      const newArray = [...array];
      const targetIndex = newArray.findIndex(item => item === target);
      const afterIndex = newArray.findIndex(item => item === after);
      if (targetIndex === -1 || afterIndex === -1) {
        // Handle the case when either the target or after object is not found in the array
        console.error('Target or After object not found in the array');
        return newArray;
      }
      // Remove the target object from its current position
      newArray.splice(targetIndex, 1);
      // Insert the target object after the after object
      newArray.splice(afterIndex + 1, 0, target);
      return newArray;
    };
    export const uniqArray = <T = any>(
      array: any[],
      uniqueProperty?: keyof T,
    ) => {
      return Utils.uniqArray(array, uniqueProperty);
    };
    export const sortKeys = obj => {
      return Utils.sortKeys(obj);
    };
    export const fuzzy = <T = any>(
      query: string,
      list: T[],
      valueFn?: (modelFromList: T) => string,
    ) => {
      // console.log('fuzzy search', query, list, valueFn)
      const fuzzyPkg = require('fuzzy');
      const resultsFuzzy = fuzzyPkg.filter(
        query,
        list.map(k => (valueFn ? valueFn(k) : k)),
      );
      const resultsFuzzyKebab = fuzzyPkg.filter(
        _.kebabCase(query),
        list.map(k => _.kebabCase((valueFn ? valueFn(k) : k) as any)),
      );
      const matches = resultsFuzzy.map(el => el.string);
      const matchesKebab = resultsFuzzyKebab.map(el => el.string);
      const results =
        resultsFuzzy.length === 0
          ? []
          : list.filter(k => {
              return matches.includes((valueFn ? valueFn(k) : k) as any);
            });
      if (matches.length === 0 && matchesKebab.length > 0) {
        const m = list.find(
          k =>
            _.kebabCase((valueFn ? valueFn(k) : k) as any) ===
            _.first(matchesKebab),
        );
        results.push(m);
        matches.push((valueFn ? valueFn(m) : m) as any);
      }
      return { matches, results };
    };
  }
  //#endregion

  //#region numbers
  export class HelpersNumber {
    /**
     * @deprecated
     * use _.random()
     */
    randomInteger = (max, min) => Math.round(Math.random() * (max - min)) + min;
  }
  //#endregion

  //#region strings
  export namespace strings {
    export const interpolateString = (value: string) => {
      if (typeof value !== 'string') {
        Helpers.warn(
          '[taon-heleprs] Value for interpolation is not string: ',
          value,
        );
        return value;
      }
      return {
        withParameters<T = any>(parameters: T) {
          if (typeof parameters !== 'object') {
            Helpers.log(parameters as any);
            Helpers.warn('[taon-heleprs] Parameters are not a object: ');
            return value;
          }
          return value.replace(/{([^{}]*)}/g, function (a, b) {
            var r = parameters[b];
            return typeof r === 'string' || typeof r === 'number' ? r : a;
          } as any);
        },
      };
    };
    export const numValue = (pixelsCss: string) => {
      // tslint:disable-next-line:radix
      return parseInt(pixelsCss.replace('px', ''));
    };
    export const splitIfNeed = (stringOrArr: string | string[]): string[] => {
      let res = [];
      if (_.isArray(stringOrArr)) {
        res = stringOrArr.map(s => {
          return s.trim();
        });
      }
      if (_.isString(stringOrArr)) {
        res = stringOrArr.split(/\s*[\s,]\s*/);
      }
      return res.filter(f => !!f && f.trim() !== '');
    };
    export const removeDoubleOrMoreEmptyLines = (s: string) => {
      s = s
        ?.split('\n')
        .map(f => f.trimRight())
        .join('\n');
      return s?.replace(/(\r\n|\r|\n){2,}/g, '$1\n');
    };
    export const plural = (word: string, amount?: number): string => {
      if (amount !== undefined && amount === 1) {
        return word;
      }
      const plural: {
        [key: string]: string;
      } = {
        '(quiz)$': '$1zes',
        '^(ox)$': '$1en',
        '([m|l])ouse$': '$1ice',
        '(matr|vert|ind)ix|ex$': '$1ices',
        '(x|ch|ss|sh)$': '$1es',
        '([^aeiouy]|qu)y$': '$1ies',
        '(hive)$': '$1s',
        '(?:([^f])fe|([lr])f)$': '$1$2ves',
        '(shea|lea|loa|thie)f$': '$1ves',
        sis$: 'ses',
        '([ti])um$': '$1a',
        '(tomat|potat|ech|her|vet)o$': '$1oes',
        '(bu)s$': '$1ses',
        '(alias)$': '$1es',
        '(octop)us$': '$1i',
        '(ax|test)is$': '$1es',
        '(us)$': '$1es',
        '([^s]+)$': '$1s',
      };
      const irregular: {
        [key: string]: string;
      } = {
        move: 'moves',
        foot: 'feet',
        goose: 'geese',
        sex: 'sexes',
        child: 'children',
        man: 'men',
        tooth: 'teeth',
        person: 'people',
      };
      const uncountable: string[] = [
        'sheep',
        'fish',
        'deer',
        'moose',
        'series',
        'species',
        'money',
        'rice',
        'information',
        'equipment',
        'bison',
        'cod',
        'offspring',
        'pike',
        'salmon',
        'shrimp',
        'swine',
        'trout',
        'aircraft',
        'hovercraft',
        'spacecraft',
        'sugar',
        'tuna',
        'you',
        'wood',
      ];
      // save some time in the case that singular and plural are the same
      if (uncountable.indexOf(word.toLowerCase()) >= 0) {
        return word;
      }
      // check for irregular forms
      for (const w in irregular) {
        const pattern = new RegExp(`${w}$`, 'i');
        const replace = irregular[w];
        if (pattern.test(word)) {
          return word.replace(pattern, replace);
        }
      }
      // check for matches using regular expressions
      for (const reg in plural) {
        const pattern = new RegExp(reg, 'i');
        if (pattern.test(word)) {
          return word.replace(pattern, plural[reg]);
        }
      }
      return word;
    };
    export const singular = (word: string, amount?: number): string => {
      if (amount !== undefined && amount !== 1) {
        return word;
      }
      const singular: {
        [key: string]: string;
      } = {
        '(quiz)zes$': '$1',
        '(matr)ices$': '$1ix',
        '(vert|ind)ices$': '$1ex',
        '^(ox)en$': '$1',
        '(alias)es$': '$1',
        '(octop|vir)i$': '$1us',
        '(cris|ax|test)es$': '$1is',
        '(shoe)s$': '$1',
        '(o)es$': '$1',
        '(bus)es$': '$1',
        '([m|l])ice$': '$1ouse',
        '(x|ch|ss|sh)es$': '$1',
        '(m)ovies$': '$1ovie',
        '(s)eries$': '$1eries',
        '([^aeiouy]|qu)ies$': '$1y',
        '([lr])ves$': '$1f',
        '(tive)s$': '$1',
        '(hive)s$': '$1',
        '(li|wi|kni)ves$': '$1fe',
        '(shea|loa|lea|thie)ves$': '$1f',
        '(^analy)ses$': '$1sis',
        '((a)naly|(b)a|(d)iagno|(p)arenthe|(p)rogno|(s)ynop|(t)he)ses$':
          '$1$2sis',
        '([ti])a$': '$1um',
        '(n)ews$': '$1ews',
        '(h|bl)ouses$': '$1ouse',
        '(corpse)s$': '$1',
        '(us)es$': '$1',
        s$: '',
      };
      const irregular: {
        [key: string]: string;
      } = {
        move: 'moves',
        foot: 'feet',
        goose: 'geese',
        sex: 'sexes',
        child: 'children',
        man: 'men',
        tooth: 'teeth',
        person: 'people',
      };
      const uncountable: string[] = [
        'sheep',
        'fish',
        'deer',
        'moose',
        'series',
        'species',
        'money',
        'rice',
        'information',
        'equipment',
        'bison',
        'cod',
        'offspring',
        'pike',
        'salmon',
        'shrimp',
        'swine',
        'trout',
        'aircraft',
        'hovercraft',
        'spacecraft',
        'sugar',
        'tuna',
        'you',
        'wood',
      ];
      // save some time in the case that singular and plural are the same
      if (uncountable.indexOf(word.toLowerCase()) >= 0) {
        return word;
      }
      // check for irregular forms
      for (const w in irregular) {
        const pattern = new RegExp(`${irregular[w]}$`, 'i');
        const replace = w;
        if (pattern.test(word)) {
          return word.replace(pattern, replace);
        }
      }
      // check for matches using regular expressions
      for (const reg in singular) {
        const pattern = new RegExp(reg, 'i');
        if (pattern.test(word)) {
          return word.replace(pattern, singular[reg]);
        }
      }
      return word;
    };
  }
  //#endregion

  //#region paths
  export namespace paths {
    export function create(...pathPart: string[]) {
      return path.join(...pathPart);
    }

    export function PREFIX(baseFileName) {
      return `${BaselineSiteJoinprefix}${baseFileName}`;
    }
    export function removeRootFolder(filePath: string) {
      return filePath.replace(
        new RegExp(`^${config.regexString.pathPartStringRegex}`, 'g'),
        '',
      );
    }
    export function removeExtension(filePath: string) {
      return removeExt(filePath);
      // const ext = path.extname(filePath);
      // return path.join(path.dirname(filePath), path.basename(filePath, ext))
    }
    export function removeExt(filePath: string) {
      return filePath.replace(/\.[^\/.]+$/, '');
    }
  }
  //#endregion

  //#region checksum
  export const checksum = (
    absolutePathToFileOrContent: string,
    algorithm?: 'md5' | 'sha1',
  ) => {
    //#region @backendFunc
    const fileContent = path.isAbsolute(absolutePathToFileOrContent)
      ? Helpers.readFile(absolutePathToFileOrContent)
      : absolutePathToFileOrContent;
    const { createHash } = require('crypto');
    return createHash(algorithm || 'md5')
      .update(fileContent, 'utf8')
      .digest('hex');
    //#endregion
  };
  //#endregion
  //#region get value from json
  export const getValueFromJSON = (
    filepath: string,
    lodashGetPath: string,
    defaultValue = void 0,
  ): any => {
    //#region @backendFunc
    if (!fse.existsSync(filepath)) {
      return defaultValue;
    }
    const json = Helpers.readJson(filepath);
    return _.get(json, lodashGetPath, defaultValue);
    //#endregion
  };
  //#endregion
  //#region get value from jsonc
  export const getValueFromJSONC = (
    filepath: string | string[],
    lodashGetPath: string,
    defaultValue = void 0,
  ): any => {
    //#region @backendFunc
    filepath = crossPlatformPath(filepath);
    if (!fse.existsSync(filepath)) {
      return defaultValue;
    }
    const json = Helpers.readJson5(filepath);
    return _.get(json, lodashGetPath, defaultValue);
    //#endregion
  };
  //#endregion
  //#region read value from json
  export const readValueFromJson = (
    filepath: string,
    lodashGetPath: string,
    defaultValue = void 0,
  ): any => {
    //#region @backendFunc
    return HelpersTaon.getValueFromJSON(filepath, lodashGetPath, defaultValue);
    //#endregion
  };
  //#endregion
  //#region read value from json c
  export const readValueFromJsonC = (
    filepath: string,
    lodashGetPath: string,
    defaultValue = void 0,
  ): any => {
    //#region @backendFunc
    return HelpersTaon.getValueFromJSONC(filepath, lodashGetPath, defaultValue);
    //#endregion
  };
  //#endregion
  //#region set value to json
  export const setValueToJSON = (
    filepath: string | string[],
    lodashGetPath: string,
    value: any,
  ): void => {
    //#region @backendFunc
    if (_.isArray(filepath)) {
      filepath = crossPlatformPath(filepath);
    }
    if (!fse.existsSync(filepath)) {
      Helpers.warn(`Recreating unexised json file: ${filepath}`);
      Helpers.writeFile(filepath, '{}');
    }
    const json = Helpers.readJson(filepath);
    _.set(json, lodashGetPath, value);
    Helpers.writeJson(filepath, json);
    //#endregion
  };
  //#endregion
  //#region set value to jsonc
  export const setValueToJSONC = (
    filepath: string | string[],
    lodashGetPath: string,
    value: any,
  ): void => {
    //#region @backendFunc
    if (_.isArray(filepath)) {
      filepath = crossPlatformPath(filepath);
    }
    if (!fse.existsSync(filepath)) {
      Helpers.warn(`Recreating unexised json file: ${filepath}`);
      Helpers.writeFile(filepath, '{}');
    }
    const json = Helpers.readJsonC(filepath);
    _.set(json, lodashGetPath, value);
    Helpers.writeJsonC(filepath, json);
    //#endregion
  };
  //#endregion
  //#region size
  export const size = (filePath: string): number => {
    //#region @backendFunc
    if (!Helpers.exists(filePath) || Helpers.isFolder(filePath)) {
      return null;
    }
    return fse.lstatSync(filePath).size;
    //#endregion
  };
  //#endregion
  //#region path from link
  export const pathFromLink = (filePath: string): string => {
    //#region @backendFunc
    return fse.readlinkSync(filePath);
    //#endregion
  };
  //#endregion
  //#region rename folder
  export const renameFolder = (
    from: string,
    to: string,
    cwd?: string,
  ): void => {
    //#region @backendFunc
    HelpersTaon.renameFiles(from, to, cwd);
    //#endregion
  };
  //#endregion
  //#region rename files
  export const renameFiles = (from: string, to: string, cwd?: string): void => {
    //#region @backendFunc
    try {
      const directoryPath = cwd || '.';
      // Read all files in the directory
      const files = fse.readdirSync(directoryPath);
      files.forEach(file => {
        // Check if the file name includes the 'from' pattern
        if (file.includes(from)) {
          const newFileName = file.replace(from, to);
          const currentPath = path.join(directoryPath, file);
          const newPath = path.join(directoryPath, newFileName);
          // Rename the file
          fse.renameSync(currentPath, newPath);
          console.log(`Renamed file from ${currentPath} to ${newPath}`);
        }
      });
    } catch (error) {
      console.error(`Error renaming files from ${from} to ${to}:`, error);
    }
    //#endregion
  };
  //#endregion

  //#region is plain file or folder
  export const isPlainFileOrFolder = (filePath: string): boolean => {
    //#region @backendFunc
    return /^([a-zA-Z]|\-|\_|\@|\#|\$|\!|\^|\&|\*|\(|\))+$/.test(filePath);
    //#endregion
  };
  //#endregion
  //#region require uncached
  export const requireUncached = (module: string): any => {
    //#region @backendFunc
    delete require.cache[require.resolve(module)];
    return require(module);
    //#endregion
  };
  //#endregion
  //#region require js
  export const requireJs = (jsFilePath: string) => {
    //#region @backendFunc
    const orgPath = jsFilePath;
    if (!fse.existsSync(jsFilePath)) {
      jsFilePath = `${jsFilePath}.js`;
    }
    if (!fse.existsSync(jsFilePath)) {
      Helpers.error(`Not able to find path: ${orgPath}`);
    }
    let fileContent = fse.readFileSync(jsFilePath).toLocaleString();
    (() => {
      const stringForRegex = `require\\(("|')\\.\\/([a-zA-Z0-9]|\\/|\\-|\\_|\\+|\\.)*("|')\\)`;
      Helpers.log(
        `[taon-helpre][require][${jsFilePath}] stringForRegex: ${stringForRegex}`,
        1,
      );
      fileContent = fileContent
        .split('\n')
        .map(line => {
          const matches = line.match(new RegExp(stringForRegex));
          if (matches !== null) {
            // console.log('matched', matches)
            const rep = _.first(matches) as string;
            if (rep) {
              const newFilename = crossPlatformPath([
                path.dirname(jsFilePath),
                rep.split('(')[1].replace(/("|'|\))/g, ''),
              ]);
              line = line.replace(rep, `require('${newFilename}')`);
            }
            // console.log(line)
          }
          // console.log('matched', matches)
          return line;
        })
        .join('\n');
    })();
    (() => {
      const stringForRegex = `require\\(("|')([a-zA-Z0-9]|\\/|\\-|\\_|\\+|\\.)*("|')\\)`;
      Helpers.log(
        `[taon-helpre][require][${jsFilePath}] stringForRegex: ${stringForRegex}`,
        1,
      );
      fileContent = fileContent
        .split('\n')
        .map(line => {
          // console.log(`LINE: "${line}"`)
          const matches = line.match(new RegExp(stringForRegex));
          if (matches !== null) {
            // console.log('matched', matches)
            const rep = _.first(matches) as string;
            if (rep) {
              const relativePart = rep.split('(')[1].replace(/("|'|\))/g, '');
              // console.log(`RELATIVE PART: "${relativePart}"`)
              if (
                relativePart.search('/') !== -1 &&
                !relativePart.startsWith('/')
              ) {
                const newFilename = crossPlatformPath([
                  path.dirname(jsFilePath),
                  'node_modules',
                  relativePart,
                ]);
                line = line.replace(rep, `require('${newFilename}')`);
              }
            }
            // console.log(line)
          }
          // console.log('matched', matches)
          return line;
        })
        .join('\n');
    })();
    return eval(fileContent);
    //#endregion
  };
  //#endregion
  //#region try recreate dir
  export const tryRecreateDir = (dirpath: string): void => {
    //#region @backendFunc
    try {
      Helpers.mkdirp(dirpath);
    } catch (error) {
      Helpers.log(`Trying to recreate directory: ${dirpath}`);
      Helpers.sleep(1);
      Helpers.mkdirp(dirpath);
    }
    //#endregion
  };
  //#endregion
  //#region try copy from
  export const tryCopyFrom = (
    source: string,
    destination: string,
    options = {},
  ): void => {
    //#region @backendFunc
    Helpers.log(`Trying to copy from: ${source} to ${destination}`);
    destination = crossPlatformPath(destination);
    source = crossPlatformPath(source);
    if (source === destination) {
      Helpers.warn(
        '[taon-helpers] Probably error... trying to copy the same folder...',
      );
      return;
    }
    if (fse.existsSync(source) && !fse.lstatSync(source).isDirectory()) {
      // Helpers.warn(`[tryCopyFrom] This source is not directory: ${source} to ${destination}`);
      HelpersTaon.copyFile(source, destination);
      return;
    }
    if (fse.existsSync(destination.replace(/\/$/, ''))) {
      const destMaybe = destination.replace(/\/$/, '');
      const stats = fse.lstatSync(destMaybe);
      const isNotDirectory = !stats.isDirectory();
      const isSymbolicLink = stats.isSymbolicLink();
      if (isNotDirectory || isSymbolicLink) {
        rimraf.sync(destMaybe);
      }
    }
    options = _.merge(
      {
        overwrite: true,
        recursive: true,
      },
      options,
    );
    if (process.platform === 'win32') {
      // TODO QUICK_FIX
      options['dereference'] = true;
    }
    try {
      fse.copySync(source, destination, options);
    } catch (error) {
      rimraf.sync(destination);
      fse.copySync(source, destination, options);
    }
    //#endregion
  };
  //#endregion

  /**
   * @deprecated use .copy and then .remove on
   * source folder..
   *
   * This method is messing with parcel watcher
   * (moved files are not detected)
   */
  //#region move
  export const move = (
    from: string,
    to: string,
    options?: {
      purpose?: string; // for logging purposes
    },
  ): void => {
    UtilsFilesFoldersSync.move(from, to, options);
  };
  //#endregion
  //#region find children
  export const findChildren = <T = any>(
    location: string,
    createFn: (childLocation: string) => T,
    options?: {
      allowAllNames: boolean;
    },
  ): T[] => {
    //#region @backendFunc
    const { allowAllNames } = options || {};
    let folders = Helpers.values(config.folder);
    folders = folders.filter(
      f =>
        ![
          config.folder.shared,
          // TODO add something more here ?
        ].includes(f),
    );
    const notAllowed: RegExp[] = [
      '.vscode',
      'node_modules',
      ...(allowAllNames
        ? []
        : [
            ...folders,
            'e2e',
            'tmp.*',
            'dist.*',
            'tests',
            'module',
            'browser',
            'bundle*',
            'components',
            '.git',
            'bin',
            'custom',
          ]),
    ]
      .filter(f => {
        return ![config.folder.external].includes(f) && _.isString(f);
      })
      .map(s => new RegExp(`^${Utils.escapeStringForRegEx(s)}$`));
    const isDirectory = (source: string): boolean =>
      fse.lstatSync(source).isDirectory();
    const getDirectories = (source: string): string[] =>
      fse
        .readdirSync(source)
        .map(name => path.join(source, name))
        .filter(isDirectory);
    let subdirectories = getDirectories(location).filter(f => {
      const folderNam = path.basename(f);
      const allowed = notAllowed.filter(p => p.test(folderNam)).length === 0;
      return allowed;
    });
    // console.log(subdirectories)
    return subdirectories
      .map(dir => {
        // console.log('child:', dir)
        return createFn(dir);
      })
      .filter(c => !!c);
    //#endregion
  };
  //#endregion
  //#region find children navi
  export const findChildrenNavi = <T = any>(
    location: string,
    createFn: (childLocation: string) => T,
  ): T[] => {
    //#region @backendFunc
    if (!fse.existsSync(location)) {
      return [];
    }
    const notAllowed: RegExp[] = [
      '.vscode',
      'node_modules',
      ...Helpers.values(config.folder),
      'e2e',
      'tmp.*',
      'dist.*',
      'tests',
      'module',
      'browser',
      'bundle*',
      'components',
      '.git',
      '.build',
      'bin',
      'custom',
    ].map(s => new RegExp(s));
    const isDirectory = source => fse.lstatSync(source).isDirectory();
    const getDirectories = source =>
      fse
        .readdirSync(source)
        .map(name => path.join(source, name))
        .filter(isDirectory);
    let subdirectories = getDirectories(location).filter(f => {
      const folderName = path.basename(f);
      if (/.*es\-.*/.test(folderName)) {
        return true;
      }
      return notAllowed.filter(p => p.test(folderName)).length === 0;
    });
    return subdirectories
      .map(dir => {
        return createFn(dir);
      })
      .filter(c => !!c);
    //#endregion
  };
  //#endregion
  //#region get recrusive files from
  export const getRecrusiveFilesFrom = (
    dir: string,
    ommitFolders: string[] = [],
    options?: GetRecrusiveFilesFromOptions,
  ): string[] => {
    //#region @backendFunc
    options = options ? options : {};
    // const withNameOnly = options.withNameOnly;
    let files = [];
    const readedFilesAndFolders = fse.existsSync(dir)
      ? fse.readdirSync(dir)
      : [];
    const readed = readedFilesAndFolders
      .map(relativePathToFile => {
        const fullPath = crossPlatformPath([dir, relativePathToFile]);
        // console.log(`is direcotry ${fse.lstatSync(fullPath).isDirectory()} `, fullPath)
        if (fse.lstatSync(fullPath).isDirectory()) {
          if (
            ommitFolders.includes(path.basename(fullPath)) ||
            ommitFolders.includes(path.basename(path.dirname(fullPath)))
          ) {
            // Helpers.log(`Omitting: ${fullPath}`)
          } else {
            HelpersTaon.getRecrusiveFilesFrom(
              fullPath,
              ommitFolders,
              options,
            ).forEach(aa => files.push(aa));
          }
          return;
        }
        return fullPath;
      })
      .filter(f => !!f);
    if (Array.isArray(readed)) {
      readed.forEach(r => files.push(r));
    }
    return files;
    //#endregion
  };
  //#endregion
  //#region check if name allowed for taon proj
  export const checkIfNameAllowedForTaonProj = (
    folderName: string,
  ): boolean => {
    //#region @backendFunc
    const notAllowed: RegExp[] = [
      '^.vscode$',
      '^node_modules$',
      ...Helpers.values(config.tempFolders)
        .filter(f => f !== 'docs')
        .map(v => `^${v}$`),
      '^e2e$',
      '^tmp.*',
      '^dist.*',
      '^tests$',
      '^module$',
      '^browser',
      'bundle*',
      '^components$',
      '.git',
      '^bin$',
      '^custom$',
      '^linked-repos$',
    ].map(s => new RegExp(s));
    return notAllowed.filter(p => p.test(folderName)).length === 0;
    //#endregion
  };
  //#endregion
  //#region get lines from files
  export const getLinesFromFiles = (
    filename: string,
    lineCount?: number,
  ): Promise<string[]> => {
    //#region @backendFunc
    return new Promise<string[]>((resolve, reject) => {
      let stream = fse.createReadStream(filename, {
        flags: 'r',
        encoding: 'utf-8',
        fd: null,
        mode: 438, // 0666 in Octal
        // bufferSize: 64 * 1024 as any
      });
      let data = '';
      let lines = [];
      stream.on('data', function (moreData) {
        data += moreData;
        lines = data.split('\n');
        // probably that last line is "corrupt" - halfway read - why > not >=
        if (lines.length > lineCount + 1) {
          stream.destroy();
          lines = lines.slice(0, lineCount); // junk as above
          resolve(lines);
        }
      });
      stream.on('error', function () {
        reject(`Error reading ${filename}`);
      });
      stream.on('end', function () {
        resolve(lines);
      });
    });
    //#endregion
  };
  //#endregion
  //#region get most recent file name
  export const getMostRecentFileName = (dir: string): string => {
    //#region @backendFunc
    let files = HelpersTaon.getRecrusiveFilesFrom(dir);
    const underscore = require('underscore');
    // use underscore for max()
    return underscore.max(files, f => {
      // TODO refactor to lodash
      // console.log(f);
      // ctime = creation time is used
      // replace with mtime for modification time
      // console.log( `${fse.statSync(f).mtimeMs} for ${f}`   )
      return fse.statSync(f).mtimeMs;
    });
    //#endregion
  };
  //#endregion
  //#region get most recent files names
  export const getMostRecentFilesNames = (dir: string): string[] => {
    //#region @backendFunc
    const allFiles = HelpersTaon.getRecrusiveFilesFrom(dir);
    const mrf = HelpersTaon.getMostRecentFileName(dir);
    const mfrMtime = fse.lstatSync(mrf).mtimeMs;
    return allFiles.filter(f => {
      const info = fse.lstatSync(f);
      return info.mtimeMs === mfrMtime && !info.isDirectory();
    });
    //#endregion
  };
  //#endregion
  //#region remove except
  export const removeExcept = (
    fromPath: string,
    exceptFolderAndFiles: string[],
  ): void => {
    //#region @backendFunc
    fse
      .readdirSync(fromPath)
      .filter(f => {
        return !exceptFolderAndFiles.includes(f);
      })
      .map(f => path.join(fromPath, f))
      .forEach(af => Helpers.removeFolderIfExists(af));
    glob
      .sync(`${fromPath}/*.*`)
      .filter(f => {
        return !exceptFolderAndFiles.includes(path.basename(f));
      })
      .forEach(af => Helpers.removeFileIfExists(af));
    //#endregion
  };
  //#endregion
  //#region copy folder os native
  export const copyFolderOsNative = async (
    from: string,
    to: string,
    options?: {
      removeDestination?: boolean;
    },
  ): Promise<void> => {
    //#region @backendFunc
    options = options || {};
    if (options.removeDestination) {
      Helpers.removeSymlinks(to);
      Helpers.remove(to, true);
    }
    const isWin = os.platform() === 'win32';
    const escape = (p: string) =>
      isWin ? `"${p.replace(/\//g, '\\')}"` : `"${p}"`;
    const fromEscaped = escape(from);
    const toEscaped = escape(to);
    let command: string;
    if (isWin) {
      // robocopy returns code 1 for successful copy, so we ignore non-zero exit code
      // /E = copy all including empty folders
      // /NFL /NDL /NJH /NJS /NC /NS = reduce console noise
      command = `robocopy ${fromEscaped} ${toEscaped} /E /NFL /NDL /NJH /NJS /NC /NS`;
    } else {
      // -R = recursive, -p = preserve permissions
      command = `cp -Rp ${fromEscaped} ${toEscaped}`;
    }
    const { promisify } = require('util');
    const execAsync = promisify(child_process.exec);
    try {
      const { stdout, stderr } = await execAsync(command);
      if (stdout) console.log(stdout);
      if (stderr) console.error(stderr);
    } catch (err: any) {
      // robocopy returns non-zero even on success (code 1 = OK), so we allow that
      if (isWin && err.code === 1) return;
      throw new Error(`Failed to copy folder: ${err.message}`);
    }
    //#endregion
  };
  //#endregion
  //#region copy
  export const copy = (
    sourceDir: string | string[],
    destinationDir: string | string[],
    options?: {
      filter?: any;
      overwrite?: boolean;
      recursive?: boolean;
      asSeparatedFiles?: boolean;
      asSeparatedFilesAllowNotCopied?: boolean;
      asSeparatedFilesSymlinkAsFile?: boolean;
      /**
       * folders to omit: example: ['src','node_modules']
       *
       * This option works only with omitFoldersBaseFolder
       */
      omitFolders?: string[];
      /**
       * absolute path for base folder for omitFolder option
       */
      omitFoldersBaseFolder?: string;
      copySymlinksAsFiles?: boolean;
      copySymlinksAsFilesDeleteUnexistedLinksFromSourceFirst?: boolean;
      useTempFolder?: boolean;
      dontAskOnError?: boolean;
    } & CopyOptionsSync,
  ): void => {
    UtilsFilesFoldersSync.copy(sourceDir, destinationDir, options);
  };
  //#endregion
  //#region filter dont copy
  export const filterDontCopy = (
    basePathFoldersTosSkip: string[],
    projectOrBasepath: string,
  ) => {
    return UtilsFilesFoldersSync.filterDontCopy(
      basePathFoldersTosSkip,
      projectOrBasepath,
    );
  };
  //#endregion
  //#region filter only copy
  export const filterOnlyCopy = (
    basePathFoldersOnlyToInclude: string[],
    projectOrBasepath: string,
  ) => {
    return UtilsFilesFoldersSync.filterOnlyCopy(
      basePathFoldersOnlyToInclude,
      projectOrBasepath,
    );
  };
  //#endregion
  //#region copy file
  export const copyFile = (
    sourcePath: string | string[],
    destinationPath: string | string[],
    options?: {
      transformTextFn?: (input: string) => string;
      debugMode?: boolean;
      fast?: boolean;
      dontCopySameContent?: boolean;
    },
  ): boolean => {
    return UtilsFilesFoldersSync.copyFile(sourcePath, destinationPath, options);
  };
  //#endregion

  /**
   * @deprecated
   * use _.random()
   */
  //#region random integer
  export const randomInteger = (max, min) =>
    Math.round(Math.random() * (max - min)) + min;
  //#endregion

  //#region resolve
  export const resolve = (fileOrFolderPath: string): string => {
    //#region @backendFunc
    if (fileOrFolderPath.startsWith('~')) {
      fileOrFolderPath = crossPlatformPath([
        UtilsOs.getRealHomeDir(),
        fileOrFolderPath.replace(`~/`, ''),
      ]);
    }
    return crossPlatformPath(path.resolve(fileOrFolderPath));
    //#endregion
  };
  //#endregion

  //#region cliwrap
  export const CLIWRAP = (f: Function, name: string) => {
    CLASS.setName(f, name);
    return f;
  };
  //#endregion

  /**
   * @deprecated DONT USE THIS
   * Strips TypeScript types and emits plain JS files.
   * - No type-checking
   * - No bundling
   * - No tsconfig
   * - Preserves folder structure
   */
  //#region strip ts types into js
  export const stripTsTypesIntoJs = async (
    entrypointFolderAbsPathWithIndexTs: string,
    outFolderWithIndexJS: string,
  ): Promise<void> => {
    //#region @backendFunc
    //#region @esmRemove
    await UtilsTypescript.stripTsTypesIntoJs(
      entrypointFolderAbsPathWithIndexTs,
      outFolderWithIndexJS,
    );
    //#endregion
    return;
    // ESBULD does "extra" things to js output
    // entrypointFolderAbsPathWithIndexTs = crossPlatformPath(
    //   entrypointFolderAbsPathWithIndexTs,
    // );
    // const srcRoot = entrypointFolderAbsPathWithIndexTs;
    // const outRoot = outFolderWithIndexJS;
    // const esbuildImportName = 'esbuild';
    // const esbuild = await import(esbuildImportName);
    // await esbuild.build({
    //   entryPoints: [path.join(srcRoot, '**/*.ts')],

    //   outdir: outRoot,
    //   outbase: srcRoot,

    //   bundle: false, // 🚫 no graph walking
    //   format: 'esm', // matches your barrel exports
    //   platform: 'node',
    //   target: 'node20',

    //   sourcemap: false,
    //   minify: false,

    //   logOverride: {
    //     'unsupported-require-call': 'silent',
    //   },

    //   tsconfig: undefined, // 🚫 NO tsconfig
    //   logLevel: 'warning',

    //   loader: {
    //     '.ts': 'ts',
    //   },
    // });

    //#endregion
  };
  //#endregion

  //#region bundle code into single file
  export const bundleCodeIntoSingleFile = async (
    pathToJsFile: string,
    outputFilePath: string,
    options?: {
      strategy?: 'cli' | 'vscode-ext' | 'node-app' | 'electron-app';
      /**
       * ! beforeWrite needs to return output
       */
      beforeWrite?: (options: {
        output?: string;
        copyToDestination?: (fileOrFolderAbsPath: string) => void;
      }) => string;
      additionalExternals?: string[];
      additionalReplaceWithNothing?: string[];
      skipFixingSQLlite?: boolean;
      minify?: boolean;
      /**
       * TODO
       */
      prod?: boolean;
      useTsConfig?: boolean;
      format?: BuildOptions['format'];
      target?: BuildOptions['target'];
    },
  ): Promise<void> => {
    //#region @backendFunc
    let {
      beforeWrite,
      additionalExternals,
      additionalReplaceWithNothing,
      skipFixingSQLlite,
      minify,
      prod,
      strategy,
      useTsConfig,
      format,
      target,
    } = options || {};
    if (!strategy) {
      strategy = 'cli';
    }
    if (!format) {
      format = 'cjs';
    }

    if (!target) {
      target = 'node20';
    }

    Helpers.info(`Bundling to single file (strategy = ${strategy})
       ${pathToJsFile}
       to
        ${outputFilePath}
       `);
    let replaceWithNothing = Utils.uniqArray([
      'esbuild',
      ...(additionalReplaceWithNothing || []),
    ]);
    let externals = Utils.uniqArray([
      'esbuild',
      'electron',
      'vscode',
      'ts-node',
      // 'webpack',
      // 'typescript',
      ...(additionalExternals || []),
    ]);
    Helpers.logInfo(`Externals for bundle: ${externals.join(',')}`);
    // if (strategy === 'vscode-ext') {
    //   // typescript is needed/bundle with vscode extension
    //   externals = externals.filter(f => f !== 'typescript');
    // }
    if (strategy === 'vscode-ext') {
      replaceWithNothing.push('ts-node');
      if (prod) {
        // target = 'es2020';
        // format = 'esm';
      }
    }
    if (strategy !== 'electron-app') {
      replaceWithNothing.push('electron');
    }
    if (strategy === 'node-app') {
      externals.push('sql.js');
    }
    Helpers.logInfo(
      `Replace with 'nothing' in destination bundle (format=${format}, target=${target}):
       ${replaceWithNothing.join(',')}`,
    );
    Helpers.taskStarted(`Bundling node_modules for file: ${pathToJsFile}`);
    // debugger
    const esbuildImportName = 'esbuild';
    const esbuild = await import(esbuildImportName);
    const data = await esbuild.build({
      entryPoints: [pathToJsFile],
      bundle: true,
      platform: 'node',
      target, // closest to es2022 in runtime
      minify: !!minify,
      sourcemap: false,
      treeShaking: true,
      external: externals, // array of package names to leave unbundled
      // outfile: outputFilePath, // or use write: false if you want in-memory result
      write: false, // don’t write to disk, just return the result
      logLevel: 'silent', // like quiet: true
      format, // CommonJS output like NCC
      ...(useTsConfig
        ? {
            tsconfigRaw: {
              compilerOptions: {
                skipLibCheck: true,
                strict: false,
                jsx: 'preserve',
                experimentalDecorators: true,
                emitDecoratorMetadata: true, // if you use TypeORM / Angular DI
                useDefineForClassFields: false, // Angular-safe default
              },
            },
          }
        : {}),
    } as BuildOptions);
    let output = data.outputFiles[0].text;
    // const data = await require('@vercel/ncc')(pathToJsFile, {
    //   //#region ncc options
    //   // provide a custom cache path or disable caching
    //   cache: false,
    //   // externals to leave as requires of the build
    //   externals,
    //   // directory outside of which never to emit assets
    //   // filterAssetBase: process.cwd(), // default
    //   minify: !!minify, // default
    //   sourceMap: false, // default
    //   // assetBuilds: false, // default
    //   // sourceMapBasePrefix: '../', // default treats sources as output-relative
    //   // when outputting a sourcemap, automatically include
    //   // source-map-support in the output file (increases output by 32kB).
    //   // sourceMapRegister: true, // default
    //   watch: false, // default
    //   license: '', // default does not generate a license file
    //   target: 'es2022', // default
    //   v8cache: false, // default
    //   quiet: false, // default
    //   debugLog: false, // default
    //   //#endregion
    // });
    // let output = data.code;
    if (!skipFixingSQLlite) {
      output = UtilsQuickFixes.replaceKnownFaultyCode(output);
    }
    replaceWithNothing.forEach(r => {
      if (output) {
        output = UtilsQuickFixes.replaceElectronWithNothing(output, r);
      }
    });
    if (_.isFunction(beforeWrite)) {
      output = await Helpers.runSyncOrAsync({
        functionFn: beforeWrite,
        arrayOfParams: [
          {
            output,
            copyToDestination(fileOrFolderAbsPath: string): void {
              const destiantion = crossPlatformPath([
                path.dirname(outputFilePath),
                path.basename(fileOrFolderAbsPath),
              ]);
              if (Helpers.isFolder(fileOrFolderAbsPath)) {
                HelpersTaon.copy(fileOrFolderAbsPath, destiantion);
              } else {
                HelpersTaon.copy(fileOrFolderAbsPath, destiantion);
              }
            },
          },
        ],
      });
    }
    Helpers.writeFile(outputFilePath, output);
    Helpers.taskDone('[ncc] Bundling done');
    //#endregion
  };
  //#endregion
  //#region uniq array
  export const uniqArray = <T = any>(
    array: any[],
    uniqueProperty?: keyof T,
  ): T[] => {
    //#region @backendFunc
    // @ts-ignore
    return HelpersTaon.arrays.uniqArray<T>(array, uniqueProperty);
    //#endregion
  };
  //#endregion
  //#region slash
  export const slash = (pathFromWindowsOrUnixType: string) => {
    //#region @backendFunc
    return crossPlatformPath(pathFromWindowsOrUnixType);
    //#endregion
  };
  //#endregion
  //#region is elevated
  export const isElevated = async () => {
    //#region @backend
    if (!(await isElevatedCore())) {
      Helpers.error(
        `[taon-helpers] Please run this program as sudo (or admin on windows)`,
        false,
        true,
      );
    }
    //#endregion
  };
  //#endregion
  //#region mesure exection in ms
  export const mesureExectionInMs = async (
    description: string,
    functionToExecute: Function,
    ...functionArguments: any[]
  ): Promise<number> => {
    var start = new Date();
    await Helpers.runSyncOrAsync({
      functionFn: functionToExecute,
      arrayOfParams: functionArguments,
    });
    //@ts-ignore
    var end = new Date() - start;
    if (Helpers.getIsBrowser()) {
      Helpers.info(`Execution time: ${end.toString()}ms for "${description}"`);
    }
    //#region @backend
    Helpers.info(
      `Execution time: ${CLI.chalk.bold(end.toString())}ms for "${CLI.chalk.bold(description)}"`,
    );
    //#endregion
    return end;
  };
  //#endregion
  //#region mesure exection in ms sync
  export const mesureExectionInMsSync = (
    description: string,
    functionToExecute: () => void,
  ): number => {
    var start = new Date();
    functionToExecute();
    //@ts-ignore
    var end = new Date() - start;
    if (Helpers.getIsBrowser()) {
      Helpers.info(`Execution time: ${end.toString()}ms for "${description}"`);
    }
    //#region @backend
    Helpers.info(
      `Execution time: ${CLI.chalk.bold(end.toString())}ms for "${CLI.chalk.bold(description)}"`,
    );
    //#endregion
    return end;
  };
  //#endregion
  //#region wait for condition
  export const waitForCondition = (
    conditionFn: (any) => boolean,
    howOfftenCheckInMs = 1000,
  ) => {
    return new Promise(async (resolve, reject) => {
      const result = await Helpers.runSyncOrAsync({ functionFn: conditionFn });
      if (result) {
        resolve(void 0);
      } else {
        setTimeout(() => {
          waitForCondition(conditionFn, howOfftenCheckInMs).then(() => {
            resolve(void 0);
          });
        }, howOfftenCheckInMs);
      }
    });
  };
  //#endregion
  //#region get method name
  export const getMethodName = (classObject, method): string => {
    var methodName = null;
    Object.getOwnPropertyNames(classObject).forEach(prop => {
      if (classObject[prop] === method) {
        methodName = prop;
      }
    });
    if (methodName !== null) {
      return methodName;
    }
    var proto = Object.getPrototypeOf(classObject);
    if (proto) {
      return getMethodName(proto, method);
    }
    return null;
  };
  //#endregion
  //#region fix webpack env
  export const fixWebpackEnv = (env: Object) => {
    _.forIn(env, (v, k) => {
      const value: string = v as any;
      if (value === 'true') env[k] = true;
      if (value === 'false') env[k] = false;
    });
  };
  //#endregion
  //#region worker calculate array
  export const workerCalculateArray = async (
    dataToSplit: any[],
    operation: (
      dataChunk: any[],
      workerNumber?: number | undefined,
    ) => Promise<void>,
    options?: {
      maxesForWorkes?: {
        [workerMaxes: number]: number;
      };
      workerLimit?: number;
      globals?: any;
    },
  ) => {
    //#region @backend
    let { maxesForWorkes, workerLimit, globals } = options || {};
    if (_.isUndefined(globals)) {
      globals = {};
    }
    if (_.isUndefined(maxesForWorkes)) {
      maxesForWorkes = {
        0: 5, // no worker for 5 chunks
        1: 10, // 1 worker up to 10 chunks
        2: 15, // 2 workers up to 15 chunks,
        3: 25, // 2 workers up to 15 chunks,
        // above 15 chunks => {workerLimit}
      };
    }
    if (_.isUndefined(workerLimit) || workerLimit === Infinity) {
      workerLimit = os.cpus().length - 1;
    }
    if (workerLimit <= 0) {
      workerLimit = 0;
    }
    if (
      (_.isNumber(maxesForWorkes[0]) &&
        maxesForWorkes[0] > 0 &&
        dataToSplit.length <= maxesForWorkes[0]) ||
      workerLimit === 0
    ) {
      return await operation(dataToSplit, void 0);
    }
    const workersNumber = Number(
      Object.keys(maxesForWorkes)
        .filter(key => key != '0')
        .sort()
        .reverse()
        .find(key => maxesForWorkes[key] <= dataToSplit.length),
    );
    // Helpers.log('workersNumber', workersNumber)
    // Helpers.log('_.isNumber(workersNumber)', _.isNumber(workersNumber))
    let chunks: any[][] = [];
    if (_.isNumber(workersNumber)) {
      const splitEven = Math.floor(dataToSplit.length / workersNumber);
      for (let workerIndex = 0; workerIndex <= workersNumber; workerIndex++) {
        if (workerIndex === workersNumber) {
          chunks[chunks.length - 1] = chunks[chunks.length - 1].concat(
            dataToSplit.slice(workerIndex * splitEven, dataToSplit.length),
          );
        } else {
          chunks.push(
            dataToSplit.slice(
              workerIndex * splitEven,
              workerIndex * splitEven + splitEven,
            ),
          );
        }
      }
    }
    const promises = [];
    for (let n = 0; n < chunks.length; n++) {
      ((chunks, n) => {
        const dataChunk = chunks[n];
        Helpers.log(`worker ${n} ` + dataChunk.join(',\t'));
        const Task = require('task.js');
        // Helpers.log('pass to worker', Helpers)
        let task = new Task({
          globals: _.merge(globals, {
            n,
            dataChunk,
          }),
          requires: {
            request: 'request-promise',
          },
        });
        promises.push(task.run(operation));
      })(chunks, n);
    }
    return await Promise.all(promises);
    //#endregion
  };
  //#endregion
  //#region check environment
  export const checkEnvironment = (deps?: CoreModels.GlobalDependencies) => {
    //#region @backendFunc
    return CLI.checkEnvironment(deps);
    //#endregion
  };
  //#endregion
  /**
   * Mixing for multiclass inheritance
   *
   * How to use It:
   *
   * class Wolverine {}
   * class Jean {}
   * export class Child {}
   * export interface MyChild implements Wolverine, Jean {}
   * applyMixing(Child,[Wolverine, Jean]);
   *
   * @param derivedCtor Target Class
   * @param baseCtors Base Classes
   */
  //#region apply mixins
  export function applyMixins(derivedCtor: any, baseCtors: any[]) {
    baseCtors.forEach(baseCtor => {
      Object.getOwnPropertyNames(baseCtor.prototype).forEach(name => {
        Object.defineProperty(
          derivedCtor.prototype,
          name,
          Object.getOwnPropertyDescriptor(baseCtor.prototype, name),
        );
      });
    });
  }
  //#endregion
}
