//#region imports

import {
  child_process,
  config,
  crossPlatformPath,
  dateformat,
  fse,
  Helpers,
  path,
  UtilsExecProc,
  UtilsOs,
  UtilsTerminal,
  _,
  CLI,
} from 'tnp-core/src';

import { UtilsVSCode } from './utils-vscode';
//#endregion

export namespace UtilsGit {
  const tempGitCommitMsgFile = 'tmp-git-commit-name.txt';

  //#region add origin if not exists
  export const addOriginIfNotExists = async (
    cwd: string,
    origin: string,
    originUrl: string,
  ): Promise<boolean> => {
    //#region @backendFunc
    //#region @backendFunc
    if (!origin) {
      Helpers.info(
        `[addOriginIfNotExists] Cant update empty origin for ${cwd}`,
      );
      return false;
    }

    if (!originUrl) {
      Helpers.info(
        `[addOriginIfNotExists]  Cant update empty origin url for ${cwd}`,
      );
      return false;
    }
    const currentOriginUrl = getOriginURL(cwd, origin);
    if (
      !currentOriginUrl ||
      (_.isString(currentOriginUrl) && currentOriginUrl === '.git')
    ) {
      try {
        Helpers.run(`git remote add ${origin} ${originUrl}`, {
          cwd,
          output: false,
        }).sync();
        return true;
      } catch (error) {
        Helpers.warn(`Not able add origin "${origin}" ${originUrl}
            to ${cwd} `);
        return false;
      }
    }
    return false;
    //#endregion
    //#endregion
  };
  //#endregion

  //#region tag and push to git repo
  export const tagAndPushToGitRepo = async (
    cwd: string,
    options: {
      newVersion: string;
      skipAskingQuestionBeforePush: boolean;
      isCiProcess: boolean;
      customOrigin?: string;
      skipTag?: boolean; // if true, it will not tag the commit
      commitWhenEmpty?: boolean;
    },
  ): Promise<void> => {
    //#region @backendFunc
    //#region @backendFunc
    const {
      newVersion,
      skipAskingQuestionBeforePush,
      isCiProcess,
      customOrigin,
    } = options;
    const tagName = `v${newVersion}`;
    stageAllAndCommit(cwd, `release: ${tagName}`, !!options.commitWhenEmpty);
    const tagMessage = 'new version ' + newVersion;
    if (!options.skipTag) {
      try {
        Helpers.run(`git tag -a ${tagName} ` + `-m "${tagMessage}"`, {
          cwd,
          output: false,
        }).sync();
      } catch (error) {
        throw new Error(`Not able to tag project`);
      }
    }
    // const lastCommitHash = project.git.lastCommitHash();
    // project.packageJson.setBuildHash(lastCommitHash);
    if (
      skipAskingQuestionBeforePush ||
      (await UtilsTerminal.confirm({
        message:
          `Push changes to git repo ` +
          `(${getOriginURL(cwd)}#${currentBranchName(cwd)}) ?`,
        defaultValue: true,
      }))
    ) {
      Helpers.log('Pushing to git repository... ');
      Helpers.log(`Git branch: ${currentBranchName(cwd)}`);
      if (
        !(await pushCurrentBranch(cwd, {
          askToRetry: !isCiProcess,
          origin: customOrigin,
        }))
      ) {
        throw `Not able to push to git repository`;
      }
      Helpers.info('Pushing to git repository done.');
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get all tags
  export const getAllTags = async (cwd: string) => {
    //#region @backendFunc
    //#region @backendFunc
    const simpleGit = require('simple-git');
    const git = simpleGit(cwd);
    try {
      const tags = await git.tags();
      return tags.all; // array of tag names
    } catch (error) {
      console.error('Failed to fetch tags:', error);
      return [];
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region is valid repo url
  export const isValidRepoUrl = (url: string): boolean => {
    //#region @backendFunc
    const regex =
      /^([A-Za-z0-9]+@|http(|s)\:\/\/)([A-Za-z0-9.]+(:\d+)?)(?::|\/)([\d\/\w.-]+?)(\.git)?$/;
    const res = regex.test(url);
    return res;
    //#endregion
  };
  //#endregion
  //#region remove tag
  export const removeTag = (cwd: string, tagName: string) => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      child_process.execSync(`git tag -d ${tagName}`, { cwd });
      Helpers.info(`Tag "${tagName}" removed successfully.`);
    } catch (error) {
      Helpers.warn(
        `[${config.frameworkName}-helpers] not able to remove tag ${tagName} in ${cwd}`,
        true,
      );
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get action msg reset git hard commit
  export const getACTION_MSG_RESET_GIT_HARD_COMMIT = () => {
    //#region @backendFunc
    return '$$$ update $$$';
    //#endregion
  };
  //#endregion
  //#region last commit hash
  export const lastCommitHash = (cwd): string => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][lastcommithash] ' + cwd, 1);
    try {
      let hash =
        isInsideGitRepo(cwd) &&
        child_process
          .execSync(`git log -1 --format="%H"`, { cwd })
          .toString()
          .trim();
      return hash;
    } catch (e) {
      Helpers.log(e, 1);
      Helpers.log(
        `[taon-helpers][lastCommitHash] Not able to get last commit hash for repository in ${cwd}`,
        1,
      );
      return null;
    }
    //#endregion
  };
  //#endregion
  //#region penultimate commit hash
  export const penultimateCommitHash = (cwd): string => {
    //#region @backendFunc
    Helpers.log('[penultimateCommitHash] ' + cwd, 1);
    try {
      let hash =
        isInsideGitRepo(cwd) &&
        child_process
          .execSync(`git log -2 --format="%H"`, { cwd })
          .toString()
          .trim();
      return hash;
    } catch (e) {
      Helpers.log(e, 1);
      Helpers.log(
        `[lastCommitHash] Not able to get last commit hash for repository in ${cwd}`,
        1,
      );
      return null;
    }
    //#endregion
  };
  //#endregion
  //#region check tag exists
  export const checkTagExists = (tag: string, cwd = process.cwd()): boolean => {
    //#region @backendFunc
    Helpers.log('[checkTagExists] ' + cwd, 1);
    if (!hasAnyCommits(cwd)) {
      return false;
    }
    const command = `git show-ref --tags ${tag}`.trim();
    const result = (Helpers.commandOutputAsString(command, cwd) || '') !== '';
    return result;
    //#endregion
  };
  //#endregion
  //#region last tag version name
  export const lastTagVersionName = (cwd: string): string => {
    //#region @backendFunc
    Helpers.log('[lastTagVersionName] ' + cwd, 1);
    if (!hasAnyCommits(cwd)) {
      return '';
    }
    try {
      if (process.platform === 'win32' && UtilsOs.isRunningInWindowsCmd()) {
        let tagOnCMd = Helpers.commandOutputAsString(
          `for /f %i in ('git rev-list --tags --max-count=1') do @git describe --tags %i`,
        );
        console.log({ tagOnCMd });
        tagOnCMd = tagOnCMd.toString().trim();
        return tagOnCMd ? tagOnCMd : '';
      }
      const latestCommit = Helpers.commandOutputAsString(
        `git rev-list --tags --max-count=1`,
        cwd,
      )
        .toString()
        .trim();
      if (!latestCommit) {
        return '';
      }
      const tag = Helpers.commandOutputAsString(
        `git describe --tags ${latestCommit}`,
        cwd,
      )
        .toString()
        .trim();
      if (!tag) {
        return '';
      }
      return tag;
    } catch (e) {
      Helpers.warn(
        `[lastCommitHash] Not able to get last commit version name for repository in ${cwd}`,
        false,
      );
      return '';
    }
    //#endregion
  };
  //#endregion
  //#region last tag name for major version
  export const lastTagNameForMajorVersion = (
    cwd,
    majorVersion: string,
  ): string => {
    //#region @backendFunc
    Helpers.log(
      '[taon-helpers][lastTagNameForMajorVersion] ' +
        cwd +
        '  major ver:' +
        majorVersion,
    );
    const tag = lastTagVersionName(cwd);
    if (!tag) {
      return '';
    }
    // git describe --match "v1.1.*" --abbrev=0 --tags $(git rev-list --tags --max-count=1)
    let tagName: string;
    const cm1 =
      `git describe --match "v${majorVersion.toString().replace('v', '')}.*" ` +
      `--abbrev=0 `;
    const cm2 =
      `git describe --match "v${majorVersion.toString().replace('v', '')}.*" ` +
      `--abbrev=0 --tags $(git rev-list --tags --max-count=1)`;
    const cm3 =
      `git describe --match "${majorVersion.toString().replace('v', '')}.*" ` +
      `--abbrev=0`;
    const cm4 =
      `git describe --match "${majorVersion.toString().replace('v', '')}.*" ` +
      `--abbrev=0 --tags $(git rev-list --tags --max-count=1)`;
    // console.log({
    //   cm1, cm2, cm3, cm4
    // })
    try {
      if (process.platform === 'win32') {
        tagName = child_process.execSync(cm1, { cwd }).toString().trim();
      } else {
        tagName = child_process.execSync(cm2, { cwd }).toString().trim();
      }
      if (tagName) {
        return tagName;
      }
    } catch (e) {
      Helpers.warn(
        `[taon-helpers][lastTagNameForMajorVersion] Not able to get last tag hash` +
          ` for major version ${majorVersion} for repository in ${cwd}`,
      );
    }
    try {
      if (process.platform === 'win32') {
        tagName = child_process.execSync(cm3, { cwd }).toString().trim();
      } else {
        tagName = child_process.execSync(cm4, { cwd }).toString().trim();
      }
      if (tagName) {
        return tagName;
      }
    } catch (e) {
      Helpers.warn(
        `[taon-helpers][lastTagNameForMajorVersion] Not able to get last tag hash` +
          ` for major version ${majorVersion} for repository in ${cwd}`,
      );
    }
    return '';
    //#endregion
  };
  //#endregion

  /**
   * @returns Relative paths
   */
  //#region get list of current git changes
  export const getListOfCurrentGitChanges = (
    cwd: string,
  ): {
    modified: string[];
    deleted: string[];
    created: string[];
  } => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      // Execute git status command to get the list of changes
      const output = Helpers.commandOutputAsString(
        'git status --porcelain',
        cwd,
        {
          biggerBuffer: true,
        },
      );
      // Split the output into lines
      const lines = output.trim().split('\n');
      // Initialize arrays to hold modified, deleted, and untracked files
      let modifiedFiles = [] as string[];
      let deletedFiles = [] as string[];
      let createdFiles = [] as string[];
      // Process each line to determine the type of change
      lines.forEach(line => {
        const [changeType, filePath] = line.trim().split(/\s+/);
        switch (changeType) {
          case 'M': // Modified
            modifiedFiles.push(filePath);
            break;
          case 'A': // Created (goes to added)
            modifiedFiles.push(filePath);
            break;
          case 'D': // Deleted
            deletedFiles.push(filePath);
            break;
          case '??': // Untracked (newly created)
            createdFiles.push(filePath);
            break;
          default:
            // Ignore other types of changes
            break;
        }
      });
      const fixFolders = (files: string[]) => {
        files = files.reduce((acc, curr) => {
          const newFiles = [curr];
          const fullPath = crossPlatformPath([cwd, curr]);
          if (Helpers.isFolder(fullPath)) {
            newFiles.push(
              ...Helpers.filesFrom(fullPath, true).map(f =>
                f.replace(cwd + '/', ''),
              ),
            );
          }
          return [...acc, ...newFiles];
        }, []);
        return files;
      };
      modifiedFiles = fixFolders(modifiedFiles);
      createdFiles = fixFolders(createdFiles);
      return {
        modified: modifiedFiles,
        deleted: deletedFiles,
        created: createdFiles,
      };
    } catch (error) {
      Helpers.error('[taon-helpers][git] Error:' + error.message, false, true);
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region last tag hash
  export const lastTagHash = (cwd: string): string => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][lastTagHash] ' + cwd, 1);
    try {
      const tag = lastTagVersionName(cwd);
      if (!tag) {
        return '';
      }
      let hash = child_process
        .execSync(`git log -1 --format=format:"%H" ${tag}`, { cwd })
        .toString()
        .trim();
      return hash;
    } catch (e) {
      Helpers.logWarn(
        `[taon-helpers][lastCommitHash] ` +
          `Not able to get last commit hash for repository in ${cwd}`,
      );
      return '';
    }
    //#endregion
  };
  //#endregion
  //#region last commit date
  export const lastCommitDate = (cwd: string): Date | null => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][lastCommitDate] ' + cwd, 1);
    try {
      let unixTimestamp =
        isInsideGitRepo(cwd) &&
        child_process
          .execSync(`git log -1 --pretty=format:%ct`, { cwd })
          .toString()
          .trim();
      return new Date(Number(unixTimestamp) * 1000);
    } catch (e) {
      Helpers.log(e, 1);
      Helpers.log(
        `[taon-helpers][lastCommitDate] Cannot counts commits in branch in: ${cwd}`,
        1,
      );
      return null;
    }
    //#endregion
  };
  //#endregion
  //#region get commit message by hash
  export const getCommitMessageByHash = async (
    cwd: string,
    hash: string,
  ): Promise<string> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      const log = await git.log({
        // from: hash.trim(), TODO this is not working with "to" ... very weird
        // to: hash.trim(), // TODO this is not working with "from" ... very weird
      });
      if (log.total === 0) {
        console.warn(
          `[taon-helpers][getCommitMessageByHash] No commit found with hash "${hash}"`,
        );
        return '';
      }
      return log.all.find(f => f.hash === hash)?.message || '';
    } catch (error) {
      console.error('Error getting commit message by hash:', error);
      throw error;
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get commit message by index
  export const getCommitMessageByIndex = async (
    cwd: string,
    index: number,
  ): Promise<string> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      // Get the list of commits with their messages
      const log = await git.log();
      // Reverse the array to handle zero-based index from the last commit
      const commitMessages = log.all;
      if (index < 0 || index >= commitMessages.length) {
        console.warn(
          `[taon-helpers][getCommitMessageByIndex] Index (${index}) out of bounds`,
        );
        return '';
      }
      // Return the commit message by index
      return commitMessages[index].message;
    } catch (error) {
      console.error('Error:', error);
      return '';
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get commit hash by index
  export const getCommitHashByIndex = async (
    cwd: string,
    index: number,
  ): Promise<string> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      // Get the list of commits with their messages
      const log = await git.log();
      // Reverse the array to handle zero-based index from the last commit
      const commits = log.all;
      if (index < 0 || index >= commits.length) {
        console.warn(
          `[taon-helpers][getCommitMessageByIndex] Index (${index}) out of bounds`,
        );
        return '';
      }
      // Return the commit message by index
      return commits[index].hash;
    } catch (error) {
      console.error('Error:', error);
      return '';
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region last commit message
  export const lastCommitMessage = (cwd): string => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][lastCommitMessage] ' + cwd, 1);
    try {
      let unixTimestamp = child_process
        .execSync(`git log -1 --pretty=%B`, { cwd })
        .toString()
        .trim();
      return unixTimestamp;
    } catch (e) {
      Helpers.log(e, 1);
      Helpers.log(
        `[taon-helpers]lastCommitMessage] Cannot display last commit message in branch in: ${cwd}`,
        1,
      );
      return null;
    }
    //#endregion
  };
  //#endregion
  //#region penultimate commit message
  export const penultimateCommitMessage = async (
    cwd: string,
  ): Promise<string> => {
    //#region @backendFunc
    return await getCommitMessageByIndex(cwd, 1);
    //#endregion
  };
  //#endregion
  //#region count commits
  export const countCommits = (cwd: string): number => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][countCommits] ' + cwd, 1);
    if (!hasAnyCommits(cwd)) {
      return 0;
    }
    try {
      Helpers.log('[taon-helpers] RUNNING COUNT COMMITS');
      // git rev-parse HEAD &> /dev/null check if any commits
      let currentLocalBranch = currentBranchName(cwd);
      let value = Number(
        isInsideGitRepo(cwd) &&
          Helpers.commandOutputAsString(
            `git rev-list --count ${currentLocalBranch}`,
            cwd,
          ).trim(),
      );
      return !isNaN(value) ? value : 0;
    } catch (e) {
      Helpers.logWarn(
        `[taon-helpers][countCommits] Cannot counts commits in branch in: ${cwd}`,
      );
      return 0;
    }
    //#endregion
  };
  //#endregion
  //#region has any commits
  export const hasAnyCommits = (cwd: string) => {
    //#region @backendFunc
    // con.log('[taon-helpers][hasAnyCommits] ' + cwd, 1)
    try {
      if (process.platform === 'win32') {
        Helpers.run('git rev-parse HEAD', {
          cwd,
          silence: true,
          output: false,
        }).sync();
        // child_process.execSync('git rev-parse HEAD', { cwd, stdio: ['pipe',] }).toString().trim()
      } else {
        Helpers.run('git rev-parse HEAD &> /dev/null', {
          cwd,
          silence: true,
          output: false,
        }).sync();
      }
      return true;
    } catch (e) {
      return false;
    }
    //#endregion
  };
  //#endregion
  //#region is in merge process
  export const isInMergeProcess = (cwd: string) => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][hasAnyCommits] ' + cwd, 1);
    try {
      const message = (child_process.execSync(`git status`, { cwd }) || '')
        .toString()
        .trim();
      return message.search('Unmerged paths:') !== -1;
    } catch (e) {
      return false;
    }
    //#endregion
  };
  //#endregion
  //#region get branches names
  export const getBranchesNames = (
    cwd: string,
    pattern?: string | RegExp,
  ): string[] => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][getBranchesNames] ' + cwd, 1);
    try {
      let branchPattern = pattern;
      if (_.isString(pattern)) {
        branchPattern = new RegExp(pattern.replace(/[^a-zA-Z0-9]+/g, '.*'));
      }
      const command = `git branch -a`;
      // console.log({ command, cwd })
      const branchNamesFromStdout = Helpers.commandOutputAsString(
        command,
        cwd,
        {
          biggerBuffer: true,
        },
      );
      // console.log({ branchPattern, branchNamesFromStdout });
      const branchNamesFiltered = branchNamesFromStdout
        .toString()
        .trim()
        .split('\n')
        .map(l => l.replace('*', '').replace(`remotes/origin/`, '').trim())
        .filter(l => {
          if (l.includes('->')) {
            return false;
          }
          // console.log('testing: ' + l)
          if (_.isRegExp(branchPattern)) {
            const match = branchPattern.test(l);
            return match;
          }
          // if (_.isString(pattern)) {
          //   return l.search(pattern)
          // }
          return true;
        });
      // console.log({ _branchNames: branchNamesFiltered });
      return branchNamesFiltered;
    } catch (e) {
      Helpers.log(e);
      Helpers.log(
        '[taon-helpers][getBranchesNames] not able to get branches names',
      );
      return [];
    }
    //#endregion
  };
  //#endregion
  //#region all origins
  export const allOrigins = (
    cwd: string,
  ): {
    origin: string;
    url: string;
  }[] => {
    //#region @backendFunc
    // Determine the path to the .git/config file
    const gitConfigPath = crossPlatformPath([cwd, '.git', 'config']);
    // Read the contents of the .git/config file synchronously
    try {
      const configFile = fse.readFileSync(gitConfigPath, 'utf-8');
      const ini = require('ini');
      const config = ini.parse(configFile);
      // Extract remotes from the config object
      const remotes = Object.keys(config)
        .filter(key => key.startsWith('remote '))
        .map(remoteKey => {
          const name = remoteKey.split('"')[1]; // Parse out the name from the section key
          const url = config[remoteKey].url;
          return { origin: name, url };
        });
      return remotes;
    } catch (error) {
      return [];
    }
    //#endregion
  };
  //#endregion

  //#region helpers / git path
  //#region helpers / git path
  function gitPath(cwd: string, name: string): string {
    //#region @backendFunc

    const result = child_process
      .execFileSync('git', ['rev-parse', '--git-path', name], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      .trim();

    return crossPlatformPath(path.resolve(cwd, result));

    //#endregion
  }
  //#endregion
  //#endregion

  //#region is rebasing
  export function isRebasing(cwd: string): boolean {
    //#region @backendFunc
    return (
      fse.existsSync(gitPath(cwd, 'rebase-merge')) ||
      fse.existsSync(gitPath(cwd, 'rebase-apply'))
    );
    //#endregion
  }
  //#endregion

  //#region is merging
  export function isMerging(cwd: string): boolean {
    //#region @backendFunc
    return fse.existsSync(gitPath(cwd, 'MERGE_HEAD'));
    //#endregion
  }
  //#endregion

  //#region is cherry picking
  export function isCherryPicking(cwd: string): boolean {
    //#region @backendFunc
    return fse.existsSync(gitPath(cwd, 'CHERRY_PICK_HEAD'));
    //#endregion
  }
  //#endregion

  //#region is reverting
  export function isReverting(cwd: string): boolean {
    //#region @backendFunc
    return fse.existsSync(gitPath(cwd, 'REVERT_HEAD'));
    //#endregion
  }
  //#endregion

  //#region is bisecting
  export function isBisecting(cwd: string): boolean {
    //#region @backendFunc
    return fse.existsSync(gitPath(cwd, 'BISECT_LOG'));
    //#endregion
  }
  //#endregion

  //#region helpers / abort operation
  function abortOperation(cwd: string, command: string): boolean {
    //#region @backendFunc
    try {
      child_process.execSync(command, {
        cwd,
        stdio: 'ignore',
      });
      return true;
    } catch {
      return false;
    }
    //#endregion
  }
  //#endregion

  //#region abort rebase
  export function abortRebase(cwd: string): boolean {
    //#region @backendFunc
    return abortOperation(cwd, 'git rebase --abort');
    //#endregion
  }
  //#endregion

  //#region abort merge
  export function abortMerge(cwd: string): boolean {
    //#region @backendFunc
    return abortOperation(cwd, 'git merge --abort');
    //#endregion
  }
  //#endregion

  //#region abort cherry pick
  export function abortCherryPick(cwd: string): boolean {
    //#region @backendFunc
    return abortOperation(cwd, 'git cherry-pick --abort');
    //#endregion
  }
  //#endregion

  //#region abort revert
  export function abortRevert(cwd: string): boolean {
    //#region @backendFunc
    return abortOperation(cwd, 'git revert --abort');
    //#endregion
  }
  //#endregion

  //#region abort bisect
  export function abortBisect(cwd: string): boolean {
    //#region @backendFunc
    return abortOperation(cwd, 'git bisect reset');
    //#endregion
  }
  //#endregion

  //#region abort all git temporary operations
  export function abortAllGitTemporaryOperations(cwd: string): void {
    //#region @backendFunc
    abortRebase(cwd);
    abortMerge(cwd);
    abortCherryPick(cwd);
    abortRevert(cwd);
    abortBisect(cwd);
    //#endregion
  }
  //#endregion

  //#region abort any git temporary operations
  export function abortAnyGitTemporaryOperations(cwd: string): void {
    //#region @backendFunc
    if (isRebasing(cwd)) {
      abortRebase(cwd);
    }
    if (isMerging(cwd)) {
      abortMerge(cwd);
    }
    if (isCherryPicking(cwd)) {
      abortCherryPick(cwd);
    }
    if (isReverting(cwd)) {
      abortRevert(cwd);
    }
    if (isBisecting(cwd)) {
      abortBisect(cwd);
    }
    //#endregion
  }
  //#endregion

  //#region is in any temporary git operation
  export function isInAnyTemporaryGitOperation(cwd: string): boolean {
    //#region @backendFunc
    return (
      isRebasing(cwd) ||
      isMerging(cwd) ||
      isCherryPicking(cwd) ||
      isReverting(cwd) ||
      isBisecting(cwd)
    );
    //#endregion
  }
  //#endregion

  //#region current branch name
  export const currentBranchName = (cwd: string): string => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][currentBranchName] ' + cwd, 1);
    try {
      const branchName = child_process
        .execSync(`git rev-parse --abbrev-ref HEAD`, { cwd })
        .toString()
        .trim();
      return branchName;
    } catch (e) {
      return '';
    }
    //#endregion
  };
  //#endregion
  //#region stage all and commit
  export const stageAllAndCommit = (
    cwd: string,
    commitMessage?: string,
    allowEmpty = false,
  ): void => {
    //#region @backendFunc
    stageAllFiles(cwd);
    commit(cwd, commitMessage, allowEmpty);
    //#endregion
  };
  //#endregion
  //#region commit
  export const commit = (
    cwd: string,
    commitMessage?: string,
    allowEmpty = false,
  ): void => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][commit] ' + cwd, 1);
    if (!_.isString(commitMessage)) {
      commitMessage = 'update';
    }
    const tempCommitnameFile = crossPlatformPath([cwd, tempGitCommitMsgFile]);
    Helpers.writeFile(tempCommitnameFile, commitMessage);
    try {
      Helpers.info(`[taon-helpers][git][commit] trying to commit what it with argument:
      "${commitMessage}"
      location: ${cwd}
      `);
      var commandToExecute = `git commit ${allowEmpty ? '--allow-empty' : ''} --no-verify -F "${tempCommitnameFile}"`;
      // Helpers.info(`COMMITING WITH COMMAND: ${commandToExecute}`);
      // process.exit(0)
      Helpers.run(commandToExecute, { cwd }).sync();
      Helpers.removeFileIfExists(tempCommitnameFile);
    } catch (error) {
      Helpers.log(error);
      Helpers.removeFileIfExists(tempCommitnameFile);
      Helpers.log(
        `[taon-helpers][git][commit] not able to commit with command: ${commandToExecute}`,
      );
    }
    //#endregion
  };
  //#endregion
  //#region get origin url
  export const getOriginURL = (
    cwd: string,
    differentOriginName = '',
  ): string => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][getOriginURL] ' + cwd, 1);
    if (!isInsideGitRepo(cwd)) {
      return '';
    }
    let url = '';
    try {
      // git config --get remote.origin.url
      url = Helpers.commandOutputAsString(
        `git config --get remote.${differentOriginName ? differentOriginName : 'origin'}.url`,
        cwd,
        {
          biggerBuffer: false,
        },
      )
        .toString()
        .trim();
    } catch (error) {
      return '';
    }
    if (!url.endsWith('.git')) {
      return `${url}.git`;
    }
    return url;
    //#endregion
  };
  //#endregion
  //#region find git root
  export const findGitRoot = (cwd: string) => {
    //#region @backendFunc
    if (isGitRoot(cwd)) {
      return cwd;
    }
    let absoluteLocation = crossPlatformPath(cwd);
    let previousLocation: string;
    if (fse.existsSync(absoluteLocation)) {
      absoluteLocation = fse.realpathSync(absoluteLocation);
    }
    if (
      fse.existsSync(absoluteLocation) &&
      !fse.lstatSync(absoluteLocation).isDirectory()
    ) {
      absoluteLocation = path.dirname(absoluteLocation);
    }
    while (true) {
      if (
        path.basename(path.dirname(absoluteLocation)) ===
        config.folder.node_modules
      ) {
        absoluteLocation = path.dirname(path.dirname(absoluteLocation));
      }
      if (isGitRoot(absoluteLocation)) {
        break;
      }
      previousLocation = absoluteLocation;
      const newAbsLocation = path.join(absoluteLocation, '..');
      if (!path.isAbsolute(newAbsLocation)) {
        return;
      }
      absoluteLocation = crossPlatformPath(path.resolve(newAbsLocation));
      if (
        !fse.existsSync(absoluteLocation) &&
        absoluteLocation.split('/').length < 2
      ) {
        return;
      }
      if (previousLocation === absoluteLocation) {
        return;
      }
    }
    return absoluteLocation;
    //#endregion
  };
  //#endregion
  //#region is git root
  export const isGitRoot = (cwd: string): boolean => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][isGitRoot] ' + cwd, 1);
    if (!fse.existsSync(crossPlatformPath([cwd, '.git']))) {
      return false;
    }
    Helpers.log('[taon-helpers][isGitRepo] ' + cwd, 1);
    try {
      var rootGitCwd = Helpers.run('git rev-parse --show-toplevel', {
        biggerBuffer: false,
        cwd,
        output: false,
      })
        .sync()
        ?.toString()
        ?.trim();
      // console.log({
      //   rootGitCwd,
      //   cwd
      // })
      return (
        rootGitCwd && crossPlatformPath(rootGitCwd) === crossPlatformPath(cwd)
      );
    } catch (e) {
      return false;
    }
    //#endregion
  };
  //#endregion
  //#region is inside git repo
  export const isInsideGitRepo = (cwd: string): boolean => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][isGitRepo] ' + cwd, 1);
    if (!hasAnyCommits(cwd)) {
      return false;
    }
    try {
      var test = Helpers.run('git rev-parse --is-inside-work-tree', {
        biggerBuffer: false,
        cwd,
        output: false,
      }).sync();
    } catch (e) {
      return false;
    }
    return !!test;
    //#endregion
  };
  //#endregion

  //#region is tracked in repo
  export const isTrackedInRepo = (
    relativeFilePath: string,
    cwd: string,
  ): boolean => {
    //#region @backendFunc
    Helpers.log(`[taon-helpers][isTrackedInRepo] ${relativeFilePath}`, 1);

    if (!isInsideGitRepo(cwd)) {
      return false;
    }

    try {
      const result = Helpers.run(`git ls-files -- "${relativeFilePath}"`, {
        biggerBuffer: false,
        cwd,
        output: false,
      }).sync();

      const isTracked = !!(result || '')?.toString()?.trim();
      console.log(`is tracked=${isTracked} `, { relativeFilePath });
      return isTracked;
    } catch (e) {
      console.log(e);
      console.log('is tracked error ', { relativeFilePath });
      return false;
    }
    //#endregion
  };
  //#endregion

  //#region is ignored in repo
  export const isIgnoredInRepo = (
    relativeFilePath: string,
    cwd: string,
  ): boolean => {
    //#region @backendFunc
    //#region @backendFunc
    Helpers.log(`[taon-helpers][isIgnoredInRepo] ${relativeFilePath}`, 1);

    if (!fse.existsSync(path.resolve(cwd, relativeFilePath))) {
      return false;
    }

    if (!isInsideGitRepo(cwd)) {
      return false;
    }

    try {
      child_process.execFileSync(
        'git',
        ['check-ignore', '-q', '--', relativeFilePath],
        {
          cwd,
          stdio: 'ignore',
        },
      );

      return true;
    } catch {
      // git check-ignore:
      // 0 = ignored
      // 1 = not ignored
      return false;
    }
    //#endregion
    //#endregion
  };
  //#endregion

  //#region reset soft head
  export const resetSoftHEAD = (cwd: string, HEAD = 1): void => {
    //#region @backendFunc
    try {
      child_process.execSync(`git reset --soft HEAD~${HEAD}`, { cwd });
    } catch (error) {
      Helpers.error(
        `[${config.frameworkName}] not able to soft repository in ${cwd}`,
      );
    }
    //#endregion
  };
  //#endregion

  //#region reset hard
  export const resetHard = (
    cwd: string,
    options?: {
      HEAD?: number;
    },
  ): void => {
    //#region @backendFunc
    //#region @backendFunc
    const { HEAD } = options || {};
    Helpers.info(
      `[taon-helpers] [resetHard] ` +
        `${_.isNumber(HEAD) ? `HEAD~${HEAD}` : ''} ${cwd}`,
    );
    try {
      child_process.execSync(
        `git reset --hard ${_.isNumber(HEAD) ? `HEAD~${HEAD}` : ''}`,
        { cwd },
      );
    } catch (error) {
      Helpers.error(
        `[${config.frameworkName}] not able to reset repository in ${cwd}`,
      );
    }
    //#endregion
    //#endregion
  };
  //#endregion

  //#region reset to current common head with remote
  export function resetToCurrentCommonHeadWithRemote(
    cwd: string,
    options?: {
      branchName?: string;
      remoteName?: string;
    },
  ): string {
    //#region @backendFunc
    //#region @backendFunc
    const remoteName = options?.remoteName ?? 'origin';

    const exec = (command: string): string => {
      return child_process
        .execSync(command, {
          cwd,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'inherit'],
        })
        .trim();
    };

    const branchName = options?.branchName || exec('git branch --show-current');

    if (!branchName) {
      throw new Error(
        `Cannot synchronize Git heads in detached HEAD state: ${cwd}`,
      );
    }

    // Make sure origin/<branch> represents the latest remote state.
    child_process.execSync(
      `git fetch ${quoteGitArg(remoteName)} ${quoteGitArg(branchName)} --tags`,
      {
        cwd,
        stdio: 'inherit',
      },
    );

    const remoteBranch = `${remoteName}/${branchName}`;

    // Verify that the remote-tracking branch exists.
    exec(`git rev-parse --verify ${quoteGitArg(remoteBranch)}`);

    const commonHead = exec(`git merge-base HEAD ${quoteGitArg(remoteBranch)}`);

    if (!commonHead) {
      throw new Error(
        `No common commit exists between HEAD and ${remoteBranch}: ${cwd}`,
      );
    }

    child_process.execSync(`git reset --hard ${quoteGitArg(commonHead)}`, {
      cwd,
      stdio: 'inherit',
    });

    return commonHead;
    //#endregion
    //#endregion
  }
  //#endregion

  //#region helpers / quote git arg
  function quoteGitArg(value: string): string {
    //#region @backendFunc
    return `"${value.replace(/["\\$`]/g, '\\$&')}"`;
    //#endregion
  }
  //#endregion

  //#region pull
  export const _pull = (
    cwd: string,
    options?: {
      branchName?: string;
      defaultHardResetCommits?: number;
    },
  ): void => {
    //#region @backendFunc
    let { branchName, defaultHardResetCommits } = options || {};
    if (_.isNumber(defaultHardResetCommits)) {
      const howManyAlreadyCommits = countCommits(cwd);

      if (howManyAlreadyCommits - defaultHardResetCommits < 1) {
        defaultHardResetCommits = howManyAlreadyCommits - 1;
      }

      resetHard(cwd, { HEAD: defaultHardResetCommits });
    } else {
      resetHard(cwd);
    }
    child_process.execSync(`git pull --tags --rebase origin ${branchName}`, {
      cwd,
    });
    //#endregion
  };
  //#endregion
  //#region pull current branch
  export const pullCurrentBranch = async (
    cwd: string,
    options?: {
      askToRetry?: boolean;
      // forceOverrideTags?: boolean;
      /**
       * default true, when false it will throw error instead process.exit(0)
       */
      exitOnError?: boolean;
      defaultHardResetCommits?: number;
    },
  ): Promise<void> => {
    //#region @backendFunc
    options = options || ({} as any);
    let { askToRetry, exitOnError } = options || {};
    if (_.isUndefined(exitOnError)) {
      options.exitOnError = true;
      exitOnError = true;
    }
    Helpers.log('[taon-helpers][pullCurrentBranch] ' + cwd, 1);
    if (global['taonNonInteractive']) {
      askToRetry = false;
    }
    Helpers.log(`askToRetry: ${askToRetry}`);
    if (getOriginURL(cwd) === '') {
      Helpers.warn(
        `Not pulling branch without ` +
          `remote origin url.... in folder ${path.basename(cwd)}`,
      );
      return;
    }
    Helpers.info(
      `[taon-helpers][${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}] ` +
        `Pulling git changes in "${cwd}", origin=${getOriginURL(cwd)}  `,
    );
    let acknowledgeBeforePull = false;
    while (true) {
      const isSsh = getOriginURL(cwd).includes('git@');
      try {
        if (acknowledgeBeforePull) {
          UtilsTerminal.pressKeyAndContinueSync(
            'Press any key to continue pulling...',
          );
        }

        // abortAnyGitTemporaryOperations(cwd);

        let currentLocalBranch = currentBranchName(cwd);
        _pull(cwd, {
          ...options,
          branchName: currentLocalBranch,
        });
        if (isInAnyTemporaryGitOperation(cwd)) {
          throw `Repo in temporary git state`;
        }
        Helpers.info(
          `[taon-helpers] Branch "${currentLocalBranch}" updated successfully in ${path.basename(cwd)}`,
        );
        break;
      } catch (e) {
        // console.log(e)
        if (!askToRetry && exitOnError) {
          Helpers.error(
            `[taon-helpers] Cannot update current branch in: ${cwd}`,
            askToRetry,
            true,
          );
        }
        if (!askToRetry && !exitOnError) {
          throw e;
        }
        if (askToRetry) {
          //#region ask to retry question
          const pullOptions = {
            again: {
              name: 'Try pull again',
            },
            forceOverrideTags: {
              name: 'Force override tags and try pull again',
            },
            abortGitTemporaryOperations: {
              name: 'Abort all temporary git operations (merge,rebase etc.) and try pull again',
            },
            normalButSshOrHttpOrigin: {
              name: `Try pull again with ${isSsh ? 'HTTPS' : 'SSH'} origin ?`,
            },
            skip: {
              name: 'Skip pulling',
            },
            resetHardLast5Commits: {
              name: 'Reset hard last 5 commits and pull again',
            },
            openInVscode: {
              name: 'Open project in VSCode',
            },
            exit: {
              name: 'Exit process',
            },
          };
          const whatToDo = await UtilsTerminal.select<keyof typeof pullOptions>(
            {
              question: 'What to do ?',
              choices: pullOptions,
            },
          );
          acknowledgeBeforePull = whatToDo === 'openInVscode';
          if (whatToDo === 'normalButSshOrHttpOrigin') {
            if (isSsh) {
              await changeRemoveFromSshToHttps(cwd);
            } else {
              await changeRemoteFromHttpsToSSh(cwd);
            }
          }
          if (whatToDo === 'abortGitTemporaryOperations') {
            abortAnyGitTemporaryOperations(cwd);
            try {
              resetToCurrentCommonHeadWithRemote(cwd, {
                branchName: currentBranchName(cwd),
                remoteName: 'origin',
              });
            } catch (error) {}
            continue;
          }
          if (whatToDo === 'forceOverrideTags') {
            try {
              child_process.execSync(`git fetch origin --tags --force`, {
                cwd,
              });
            } catch (error) {}
            continue;
          }
          if (whatToDo === 'resetHardLast5Commits') {
            try {
              resetHard(cwd, { HEAD: 5 });
            } catch (error) {}
            continue;
          }
          if (whatToDo === 'openInVscode') {
            await UtilsVSCode.openFolder(cwd);
            continue;
          }
          if (whatToDo === 'skip') {
            break;
          }
          if (whatToDo === 'exit') {
            process.exit(0);
          }
          //#endregion
        }
      }
    }
    Helpers.info(
      `[${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}] DONE PULLING`,
    );
    //#endregion
  };
  //#endregion
  //#region melt action commits
  export const meltActionCommits = (cwd: string): number => {
    //#region @backendFunc
    let i = 0;
    while (true) {
      if (lastCommitMessage(cwd) === getACTION_MSG_RESET_GIT_HARD_COMMIT()) {
        Helpers.logInfo(
          `[${config.frameworkName}-helpers] Melting action commit #`,
        );
        resetSoftHEAD(cwd, 1);
        ++i;
      } else {
        // TODO breaking cli processes - put outside this fn
        // unstageAllFiles(cwd);
        return i;
      }
    }
    //#endregion
  };
  //#endregion
  //#region push current branch
  export const pushCurrentBranch = async (
    cwd: string,
    options?: {
      force?: boolean;
      origin?: string;
      askToRetry?: boolean;
      forcePushNoQuestion?: boolean;
    },
  ): Promise<boolean> => {
    //#region @backendFunc
    options = options || {};
    options.origin = options.origin ? options.origin : 'origin';
    const { askToRetry, forcePushNoQuestion = false } = options;
    let { origin } = options;
    let { force } = options;
    if (force && !forcePushNoQuestion) {
      Helpers.info(`
      Pushing force branch ${currentBranchName(cwd)} in location

${cwd}

      `);
      if (!(await UtilsTerminal.basicYesNo(`Are you sure ? `))) {
        process.exit(0);
      }
    }
    Helpers.log('[taon-helpers][pushCurrentBranch] ' + cwd, 1);
    const tmpCurrentBranchName = currentBranchName(cwd);
    while (true) {
      const isSsh = getOriginURL(cwd, options.origin).includes('git@');
      try {
        const taskName = `
    [${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}]
    Pushing ${force ? 'FORCE' : 'NORMALLY'} current branch (remote=${origin}): ${tmpCurrentBranchName}
    `;
        Helpers.info(taskName);
        const command = `git push ${force ? '-f' : ''} ${origin} ${tmpCurrentBranchName} --tags`;
        Helpers.info(
          `[git][push] [${dateformat(new Date(), 'dd-mm-yyyy HH:MM:ss')}] ${force ? 'force' : 'normal'} pushing current branch ${tmpCurrentBranchName} ,` +
            ` origin=${getOriginURL(cwd, origin)}`,
        );
        Helpers.run(command, { cwd }).sync();
        Helpers.info(taskName);
        break;
      } catch (err) {
        Helpers.error(
          `[taon-helpers] Not able to push branch ${tmpCurrentBranchName} in (origin=${origin}):
        ${cwd}`,
          true,
          true,
        );
        if (!askToRetry) {
          return false;
        }
        const pushOptions = {
          normal: {
            name: 'Try normal push again ?',
          },
          normalButSshOrHttpOrigin: {
            name: `Try normal ${isSsh ? 'HTTPS' : 'SSH'} origin push again ?`,
          },
          force: {
            name: 'Try again with force push ?',
          },
          pulAndPush: {
            name: 'Try pull and then push ?',
          },
          skip: {
            name: 'Skip pushing',
          },
          openInVscode: {
            name: 'Open in vscode window',
          },
          exit: {
            name: 'Exit process',
          },
        };
        const whatToDo = await UtilsTerminal.select<keyof typeof pushOptions>({
          question: 'What to do ?',
          choices: pushOptions,
        });
        if (whatToDo === 'normalButSshOrHttpOrigin') {
          if (isSsh) {
            await changeRemoveFromSshToHttps(cwd);
          } else {
            await changeRemoteFromHttpsToSSh(cwd);
          }
        }
        if (whatToDo === 'pulAndPush') {
          await pullCurrentBranch(cwd, {
            askToRetry,
            exitOnError: false,
          });
          continue;
        }

        if (whatToDo === 'openInVscode') {
          try {
            await UtilsVSCode.openFolder(cwd);
          } catch (error) {}
          continue;
        }
        if (whatToDo === 'skip') {
          return false;
        }
        if (whatToDo === 'exit') {
          process.exit(0);
        }
        force = whatToDo === 'force';
        continue;
      }
    }
    return true;
    //#endregion
  };
  //#endregion
  //#region default repo branch
  export const defaultRepoBranch = (cwd: string): string => {
    //#region @backendFunc
    //#region @backendFunc
    Helpers.log('[defaultRepoBranch] ' + cwd, 1);
    try {
      const raw = child_process
        .execSync(`git symbolic-ref refs/remotes/origin/HEAD`, { cwd })
        .toString()
        .trim();
      // Remove the prefix manually
      const prefix = 'refs/remotes/origin/';
      const defaultBranch = raw.startsWith(prefix)
        ? raw.slice(prefix.length)
        : raw;
      return defaultBranch;
    } catch (e) {
      Helpers.logWarn(`Cannot find default branch for repo in: ${cwd}`);
      return '';
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region checkout default branch
  export const checkoutDefaultBranch = (cwd: string): void => {
    //#region @backendFunc
    Helpers.log('[checkoutDefaultBranch] ' + cwd, 1);
    const defaultBranch = child_process
      .execSync(
        `git symbolic-ref refs/remotes/origin/HEAD | sed 's@^refs/remotes/origin/@@'`,
        { cwd },
      )
      .toString()
      .trim();
    child_process.execSync(`git checkout ${defaultBranch}`, { cwd });
    //#endregion
  };
  //#endregion
  //#region stage all files
  export const stageAllFiles = (cwd: string): void => {
    //#region @backendFunc
    try {
      child_process.execSync(`git add --all .`, { cwd });
    } catch (error) {}
    //#endregion
  };
  //#endregion
  //#region stage file
  export const stageFile = (cwd: string, fileRelativePath: string): void => {
    //#region @backendFunc
    try {
      child_process.execSync(`git add ${fileRelativePath}`, { cwd });
    } catch (error) {}
    //#endregion
  };
  //#endregion
  //#region stash
  export const stash = (
    cwd: string,
    optinos?: {
      onlyStaged?: boolean;
    },
  ): void => {
    //#region @backendFunc
    const { onlyStaged } = optinos || {};
    // console.log({ onlyStaged, cwd });
    try {
      if (onlyStaged) {
        child_process.execSync(`git stash push --staged`, { cwd });
      } else {
        child_process.execSync(`git stash -u`, { cwd });
      }
    } catch (error) {
      Helpers.info('Not able to stash changes');
      console.error(error);
    }
    //#endregion
  };
  //#endregion
  //#region rebase
  export const rebase = (cwd: string, toBranch: string): void => {
    //#region @backendFunc
    // console.log({ onlyStaged, cwd });
    try {
      child_process.execSync(`git rebase ${toBranch}`, { cwd });
    } catch (error) {
      Helpers.info('Not able to rebase');
      console.error(error);
    }
    //#endregion
  };
  //#endregion
  //#region stash apply
  export const stashApply = (cwd: string): void => {
    //#region @backendFunc
    try {
      child_process.execSync(`git stash apply`, { cwd });
    } catch (error) {}
    //#endregion
  };
  //#endregion
  //#region fetch
  export const fetch = (cwd: string, all = false): void => {
    //#region @backendFunc
    Helpers.taskStarted('Fetching git changes');
    try {
      child_process.execSync(`git fetch ${all ? '--all' : ''}`, { cwd });
    } catch (error) {
      Helpers.error('Not able to git fetch.', false, true);
    }
    Helpers.taskDone('Fetching git changes');
    //#endregion
  };
  //#endregion
  //#region clean repo from any files except dot git folder
  export const cleanRepoFromAnyFilesExceptDotGitFolder = (
    cwd: string,
  ): void => {
    //#region @backendFunc
    //#region @backendFunc
    const entries = fse.readdirSync(cwd);
    for (const entry of entries) {
      // Skip the .git directory
      if (entry === '.git') {
        continue;
      }
      const fullPath = crossPlatformPath([cwd, entry]);
      const stats = fse.statSync(fullPath);
      if (stats.isDirectory()) {
        try {
          // when link
          fse.unlinkSync(fullPath);
        } catch (error) {}
        // Recursively remove directories
        Helpers.remove(fullPath, true);
      } else {
        // Remove files
        try {
          fse.unlinkSync(fullPath);
        } catch (error) {}
      }
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region checkout
  export const checkout = (
    cwd,
    branchName: string,
    options?: {
      createBranchIfNotExists?: boolean;
      fetchBeforeCheckout?: boolean;
      switchBranchWhenExists?: boolean;
    },
  ): void => {
    //#region @backendFunc
    let {
      createBranchIfNotExists,
      fetchBeforeCheckout,
      switchBranchWhenExists,
    } = options || {};
    if (fetchBeforeCheckout) {
      fetch(cwd);
    }
    if (
      switchBranchWhenExists &&
      getBranchesNames(cwd, branchName).includes(branchName)
    ) {
      createBranchIfNotExists = false;
    }
    try {
      child_process.execSync(
        `git checkout ${createBranchIfNotExists ? '-b' : ''} ${branchName}`,
        { cwd },
      );
    } catch (error) {
      Helpers.error(`Not able to checkout branch: ${branchName}`, false, true);
    }
    //#endregion
  };
  //#endregion
  //#region checkout from to
  export const checkoutFromTo = (
    checkoutFromBranch: string,
    targetBranch: string,
    origin = 'origin',
    cwd,
  ): void => {
    //#region @backendFunc
    Helpers.log('[checkout] ' + cwd, 1);
    child_process.execSync(`git fetch`, { cwd });
    const tmpCurrentBranchName = currentBranchName(cwd);
    if (tmpCurrentBranchName === targetBranch) {
      Helpers.info('Already on proper branch.. just pulling');
      child_process.execSync(`git reset --hard`, { cwd });
      child_process.execSync(`git pull ${origin} ${checkoutFromBranch}`, {
        cwd,
      });
    } else {
      const targetBranchExists =
        getBranchesNames(cwd).filter(f => targetBranch === f).length > 0;
      child_process.execSync(`git reset --hard`, { cwd });
      if (tmpCurrentBranchName !== checkoutFromBranch) {
        child_process.execSync(`git checkout ${checkoutFromBranch}`, { cwd });
      }
      child_process.execSync(`git pull ${origin} ${checkoutFromBranch}`, {
        cwd,
      });
      if (targetBranchExists) {
        child_process.execSync(`git checkout ${targetBranch}`, { cwd });
        child_process.execSync(`git rebase ${checkoutFromBranch}`, { cwd });
      } else {
        child_process.execSync(`git checkout -b ${targetBranch}`, { cwd });
      }
    }
    //#endregion
  };
  //#endregion
  //#region revert file changes
  export const revertFileChanges = (cwd, fileReletivePath: string): void => {
    //#region @backendFunc
    try {
      Helpers.run(`git checkout ${fileReletivePath}`, { cwd }).sync();
    } catch (error) {}
    //#endregion
  };
  //#endregion

  //#region extract github owner
  export function extractGithubOwner(repoUrl: string): string | null {
    //#region @backendFunc
    if (!repoUrl) return null;

    repoUrl = repoUrl.trim();

    // SSH format: git@github.com:owner/repo.git
    const sshMatch = repoUrl.match(/^git@github\.com:(.+?)\/(.+?)(\.git)?$/);
    if (sshMatch) {
      return sshMatch[1];
    }

    // HTTPS format: https://github.com/owner/repo(.git)
    const httpsMatch = repoUrl.match(
      /^https?:\/\/github\.com\/(.+?)\/(.+?)(\.git)?$/,
    );
    if (httpsMatch) {
      return httpsMatch[1];
    }

    return null;
    //#endregion
  }
  //#endregion

  //#region get remote provider
  export const getRemoteProvider = (cwd: string): string => {
    //#region @backendFunc
    //#region @backendFunc
    const remoteUrl = getOriginURL(cwd);
    if (!remoteUrl) {
      return null;
    }
    try {
      // Handle SSH URLs like git@github.com:user/repo.git
      const sshMatch = remoteUrl.match(/^git@([^:]+):/);
      if (sshMatch) {
        return sshMatch[1];
      }
      // Handle HTTP/HTTPS URLs like https://github.com/user/repo.git
      const httpMatch = remoteUrl.match(/^https?:\/\/([^/]+)\//);
      if (httpMatch) {
        return httpMatch[1];
      }
      // Handle SSH URLs with ssh:// format
      const sshAltMatch = remoteUrl.match(/^ssh:\/\/(?:[^@]+@)?([^/]+)/);
      if (sshAltMatch) {
        return sshAltMatch[1];
      }
      return null;
    } catch (e) {
      // console.error("Failed to extract provider from remote URL:", e);
      return null;
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region clone
  export const clone = async ({
    cwd,
    url,
    destinationFolderName = '',
    throwErrors,
    override,
  }: {
    cwd: string;
    url: string;
    destinationFolderName?: string;
    throwErrors?: boolean;
    override?: boolean;
  }): Promise<string> => {
    //#region @backendFunc
    cwd = crossPlatformPath(cwd);
    if (!Helpers.exists(cwd)) {
      try {
        Helpers.mkdirp(cwd);
      } catch (error) {
        Helpers.warn(`Not able to recreate path ${cwd}`);
      }
    }
    Helpers.log('[clone] ' + cwd, 1);
    // const ALWAYS_HTTPS = true;
    if (!url) {
      Helpers.error(`[taon-helpers] no url provided for cloning`);
    }
    if (url.split(' ').length > 2) {
      // const [rUrl, rDest] = url.split(' ');
      Helpers.error(`[taon-helpers]incorrect clone url "${url}"`);
    }
    if (url.split(' ').length === 2) {
      const [rUrl, rDest] = url.split(' ');
      if (destinationFolderName) {
        Helpers.error(`[taon-helpers] wrong cloning argument

        url = "${url}"
        destinationFolderName = "${destinationFolderName}"

        cant use both at the same time
        `);
      } else {
        destinationFolderName = rDest;
        url = rUrl;
      }
    }
    if (!url.endsWith('.git')) {
      url = url + '.git';
    }
    const cloneFolderPath = crossPlatformPath(
      path
        .join(
          cwd,
          !!destinationFolderName && destinationFolderName.trim() !== ''
            ? destinationFolderName
            : path.basename(url),
        )
        .trim()
        .replace('.git', ''),
    );
    // console.log({ cloneFolderPath })
    if (override) {
      Helpers.tryRemoveDir(cloneFolderPath);
    } else if (
      Helpers.exists(cloneFolderPath) &&
      Helpers.exists(path.join(cloneFolderPath, '.git'))
    ) {
      Helpers.warn(
        `[taon-helpers] Already cloned ${path.basename(cloneFolderPath)}...`,
      );
      return cloneFolderPath;
    }
    let isHttpCommand = url.startsWith('http://') || url.startsWith('https://');
    let command = isHttpCommand
      ? `git -c http.sslVerify=false clone ${url} ${path.basename(cloneFolderPath)}`
      : `git clone ${url} ${path.basename(cloneFolderPath)}`;
    Helpers.info(`

    Cloning:
    ${command}

    `);
    if (throwErrors) {
      Helpers.run(command, { cwd }).sync();
    } else {
      while (true) {
        isHttpCommand = url.startsWith('http://') || url.startsWith('https://');
        command = isHttpCommand
          ? `git -c http.sslVerify=false clone ${url} ${path.basename(cloneFolderPath)}`
          : `git clone ${url} ${path.basename(cloneFolderPath)}`;
        Helpers.info(`Cloning from url: ${CLI.chalk.bold(url)}..`);
        try {
          Helpers.run(command, { cwd, output: false }).sync();
          break;
        } catch (error) {
          if (error?.stderr?.toString()?.search('remote: Not Found') !== -1) {
            Helpers.error(
              `[taon-helpers][git] Project not found :${url}`,
              true,
              true,
            );
          } else {
            Helpers.error(
              `[taon-helpers] Can't clone from url: ${CLI.chalk.bold(url)}..`,
              true,
              true,
            );
          }
          const cloneLinkOpt = {
            again: {
              name: 'Try again',
            },
            againDif: {
              name: `Try again with ${isHttpCommand ? 'ssh' : 'http'} url`,
            },
            skip: {
              name: 'Skip cloning this repository',
            },
            create: {
              name: 'Create repository',
            },
            exit: {
              name: 'Exit process',
            },
          };
          if (!url.includes('github.com')) {
            delete cloneLinkOpt.create;
          }

          const res = await UtilsTerminal.select<keyof typeof cloneLinkOpt>({
            question: 'What to do?',
            choices: cloneLinkOpt,
          });
          if (res === 'again') {
            continue;
          }
          if (res === 'againDif') {
            url = isHttpCommand ? originHttpToSsh(url) : originSshToHttp(url);
            continue;
          }
          if (res === 'exit') {
            process.exit(0);
          }
          if (res === 'skip') {
            break;
          }
          if (res === 'create') {
            Helpers.info(`Checking if github cli installed`);
            const githubCliInstalled = await UtilsOs.commandExistsAsync('gh');
            if (!githubCliInstalled) {
              Helpers.info(`Github CLI not installed.. `);
              await UtilsTerminal.pressAnyKeyToContinueAsync({
                message: `Press any key to try clone again..`,
              });
              continue;
            }
            try {
              const orgOrAccount = extractGithubOwner(url);

              const reponame = path.basename(url.replace('.git', ''));

              await UtilsExecProc.spawnAsync(
                `gh repo create ${orgOrAccount}/${reponame} --private `,
              ).waitUntilDoneOrThrow();

              await UtilsTerminal.pressAnyKeyToContinueAsync({
                message: `REPO CREATED. Press any key to try clone again..`,
              });
              continue;
            } catch (error) {
              await UtilsTerminal.pressAnyKeyToContinueAsync({
                message: `REPO NOT CREATE. Press any key to try clone again..`,
              });
              continue;
            }
          }
        }
      }
    }
    return cloneFolderPath;
    // const packageJson = path.join(cloneFolderPath, config.file.package_json);
    // Helpers.info(packageJson)
    // if (!Helpers.exists(packageJson) && Helpers.exists(cloneFolderPath)) {
    //   Helpers.info(`[taon-helpers] Recreating unexited package.json for project ${path.basename(cloneFolderPath)}..`);
    //   try {
    //     Helpers.run(`npm init -y`, { cwd: cloneFolderPath, output: false }).sync();
    //   } catch (error) { }
    // }
    //#endregion
  };
  //#endregion
  //#region check ifthere are some uncommited change
  export const checkIfthereAreSomeUncommitedChange = (cwd: string): boolean => {
    //#region @backendFunc
    Helpers.log(
      '[taon-helpers][checkIfthereAreSomeUncommitedChange] ' + cwd,
      1,
    );
    return thereAreSomeUncommitedChangeExcept([], cwd);
    //#endregion
  };
  //#endregion
  //#region there are some uncommited change except
  export const thereAreSomeUncommitedChangeExcept = (
    filesList: string[] = [],
    cwd: string,
  ): boolean => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][thereAreSomeUncommitedChangeExcept] ' + cwd, 1);
    filesList = filesList.map(f => crossPlatformPath(f));
    try {
      const res = Helpers.run(
        `git ls-files --deleted --modified --others --exclude-standard`,
        { output: false, cwd },
      )
        .sync()
        .toString()
        .trim();
      const list = !res
        ? []
        : res.split(/\r\n|\n|\r/).filter(f => {
            f = f?.trim();
            return !!f && !filesList.includes(crossPlatformPath(f));
          });
      return list.length > 0;
    } catch (error) {
      return false;
    }
    //#endregion
  };
  //#endregion
  //#region uncommited files
  export const uncommitedFiles = (cwd: string): string[] => {
    //#region @backendFunc
    try {
      const res = Helpers.run(
        `git ls-files --deleted --modified --others --exclude-standard`,
        { output: false, cwd },
      )
        .sync()
        .toString()
        .trim();
      const list = !res
        ? []
        : res.split(/\r\n|\n|\r/).filter(f => {
            f = f?.trim();
            return !!f;
          });
      return (list || []).map(c => crossPlatformPath(c));
    } catch (error) {
      return [];
    }
    //#endregion
  };
  //#endregion
  //#region restore last version
  export const restoreLastVersion = (
    cwd: string,
    relativeFilePath: string,
  ): void => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][restoreLastVersion] ' + cwd, 1);
    if (!Helpers.exists([cwd, relativeFilePath])) {
      return;
    }
    try {
      Helpers.log(
        `[taon-helpers][git] restoring last verion of file ${path.basename(cwd)}/${relativeFilePath}`,
      );
      Helpers.run(`git checkout -- ${relativeFilePath}`, { cwd }).sync();
    } catch (error) {
      Helpers.warn(
        `[taon-helpers][git] Not able to resotre last version of file ${relativeFilePath}`,
      );
    }
    //#endregion
  };
  //#endregion
  //#region reset files
  export const resetFiles = (
    cwd: string,
    ...relativePathes: string[]
  ): void => {
    //#region @backendFunc
    Helpers.log('[taon-helpers][resetFiles] ' + cwd, 1);
    relativePathes.forEach(p => {
      try {
        Helpers.run(`git checkout HEAD -- ${p}`, { cwd }).sync();
      } catch (err) {
        Helpers.error(
          `[taon-helpers][git] Not able to reset files: ${p} inside project ${path.basename(cwd)}.`,
          true,
          true,
        );
      }
    });
    //#endregion
  };
  //#endregion
  //#region staged files
  export const stagedFiles = (cwd: string): string[] => {
    //#region @backendFunc
    cwd = crossPlatformPath(cwd).replace(/\/$/, '');
    const command = `git diff --name-only --cached`.trim();
    const result = Helpers.commandOutputAsString(command, cwd, {}) || '';
    return (result ? result.split('\n') : []).map(relative => {
      return crossPlatformPath(relative);
    });
    //#endregion
  };
  //#endregion
  //#region get changed files
  export const getChangedFiles = async (
    cwd: string,
    commitHash: string,
  ): Promise<string[]> => {
    //#region @backendFunc
    const output = await Helpers.commandOutputAsStringAsync(
      'git diff-tree --no-commit-id --name-only -r ${commitHash}',
      cwd,
    );
    const changedFiles = output.trim().split('\n');
    return changedFiles;
    //#endregion
  };
  //#endregion
  //#region origin http to ssh
  export const originHttpToSsh = (
    originHttp: string,
    verbose = false,
  ): string => {
    //#region @backendFunc
    if (!originHttp) {
      Helpers.warn(
        `[${config.frameworkName}-helpers][originHttpToSsh] originHttp is empty or undefined`,
      );
      return originHttp;
    }
    const httpsPattern = /^https:\/\/(.+?)\/(.+?\/.+?)(\.git)?$/;
    const match = originHttp.match(httpsPattern);
    if (originHttp === 'undefined' || _.isNil(originHttp)) {
      Helpers.error(
        '[taon-helpers][originHttpToSsh] Origin URL is not defined',
      );
      return originHttp;
    }
    if (!match) {
      verbose &&
        Helpers.warn(
          'The current remote URL is not in HTTPS format:' + originHttp,
        );
      return originHttp;
    }
    const host = match[1];
    const repoPath = match[2];
    const sshUrl = `git@${host}:${repoPath}.git`;
    return sshUrl;
    //#endregion
  };
  //#endregion
  //#region change remote from https to s sh
  export const changeRemoteFromHttpsToSSh = async (
    cwd: string,
    diffrentOriginName: string = 'origin',
  ): Promise<void> => {
    //#region @backendFunc
    try {
      const currentUrl = (await getOriginURL(cwd, diffrentOriginName)) || '';
      const sshUrl = originHttpToSsh(currentUrl);
      await Helpers.run(`git remote set-url ${diffrentOriginName} ${sshUrl}`, {
        cwd,
      }).sync();
      console.log('Remote URL has been changed to:', sshUrl);
    } catch (error) {
      console.error('Failed to change remote URL:', error);
    }
    //#endregion
  };
  //#endregion
  //#region origin ssh to http
  export const originSshToHttp = (
    originSsh: string,
    verbose = false,
  ): string => {
    //#region @backendFunc
    if (!originSsh) {
      Helpers.warn(
        `[${config.frameworkName}-helpers][originSshToHttp] originSsh is empty or undefined`,
      );
      return originSsh;
    }
    const sshPattern = /^git@(.+?):(.+?\/.+?)(\.git)?$/;
    const match = originSsh.match(sshPattern);
    if (originSsh === 'undefined' || _.isNil(originSsh)) {
      Helpers.error(
        '[taon-helpers][originSshToHttp] Origin URL is not defined',
      );
      return originSsh;
    }
    if (!match) {
      verbose &&
        Helpers.warn(
          'The current remote URL is not in SSH format:' + originSsh,
        );
      return originSsh;
    }
    const host = match[1];
    const repoPath = match[2];
    const httpsUrl = `https://${host}/${repoPath}.git`;
    return httpsUrl;
    //#endregion
  };
  //#endregion
  //#region change remove from ssh to https
  export const changeRemoveFromSshToHttps = async (
    cwd: string,
    diffrentOriginName: string = 'origin',
  ): Promise<void> => {
    //#region @backendFunc
    try {
      const currentUrl = (await getOriginURL(cwd, diffrentOriginName)) || '';
      const httpsUrl = originSshToHttp(currentUrl);
      await Helpers.run(`git remote set-url origin ${httpsUrl}`, {
        cwd,
      }).sync();
      console.log('Remote URL has been changed to:', httpsUrl);
    } catch (error) {
      console.error('Failed to change remote URL:', error);
    }
    //#endregion
  };
  //#endregion
  //#region unstage all files
  export const unstageAllFiles = (cwd: string): void => {
    //#region @backendFunc
    try {
      Helpers.run(`git reset HEAD -- .`, { cwd }).sync();
    } catch (error) {}
    //#endregion
  };
  //#endregion
  //#region get changed files in commit by hash
  export const getChangedFilesInCommitByHash = async (
    cwd: string,
    hash: string,
  ): Promise<string[]> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      const diffSummary = await git.diffSummary([`${hash}^!`]);
      return diffSummary.files.map(file => file.file);
    } catch (error) {
      console.error('Error getting changed files by hash:', error);
      throw error;
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get changed files in commit by index
  export const getChangedFilesInCommitByIndex = async (
    cwd: string,
    index: number,
  ): Promise<string[]> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      const log = await git.log();
      if (index >= log.total) {
        console.warn(
          '[taon-helpers][getChangedFilesInCommitByIndex] Index out of range',
        );
        return [];
      }
      const hash = log.all[index].hash;
      return getChangedFilesInCommitByHash(cwd, hash);
    } catch (error) {
      console.error('Error getting changed files by index:', error);
      throw error;
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region changes summary
  export const changesSummary = async (
    cwd: string,
    prefix = '',
  ): Promise<string> => {
    //#region @backendFunc
    //#region @backendFunc
    try {
      const simpleGit = require('simple-git');
      const git = simpleGit(cwd);
      const changesSummary = (await git.status()).files.map(c => c.path);
      return (
        changesSummary.length === 0 ? [` --- no changes --- `] : changesSummary
      )
        .map(f => `\n${prefix}${f}`)
        .join('');
    } catch (error) {
      console.error('Error getting changes summary:', error);
      return ' --- No changes ---';
    }
    //#endregion
    //#endregion
  };
  //#endregion
  //#region get user info
  export const getUserInfo = async (
    cwd: string,
    global = false,
  ): Promise<{
    name?: string;
    email?: string;
  }> => {
    //#region @backendFunc
    try {
      const name = child_process
        .execSync(`git config ${global ? '--global' : ''} user.name`, {
          encoding: 'utf-8',
          cwd: cwd || process.cwd(),
        })
        .trim();
      const email = child_process
        .execSync(`git config ${global ? '--global' : ''} user.email`, {
          encoding: 'utf-8',
          cwd: cwd || process.cwd(),
        })
        .trim();
      return { name, email };
    } catch (error) {
      console.error('Error fetching Git user info:', error.message);
      return {};
    }
    //#endregion
  };
  //#endregion
  //#region set user infos
  export const setUserInfos = async (optinos: {
    cwd: string;
    name: string;
    email: string;
    global?: boolean;
  }): Promise<void> => {
    //#region @backendFunc
    const { cwd, name, email, global } = optinos;
    if (!global && !isInsideGitRepo(cwd)) {
      console.error('Not a Git repository:', cwd);
      return;
    }
    try {
      child_process.execSync(
        `git config ${global ? '--global' : ''} user.name "${name}"`,
        { cwd },
      );
      child_process.execSync(
        `git config ${global ? '--global' : ''} user.email "${email}"`,
        { cwd },
      );
    } catch (error) {
      console.error('Error setting Git user info:', error.message);
      await UtilsTerminal.pressAnyKeyToContinueAsync();
    }
    //#endregion
  };
  //#endregion
  //#region backup branch
  export const backupBranch = async (
    cwd: string,
    branchName?: string,
  ): Promise<string> => {
    //#region @backendFunc
    //#region @backendFunc
    const orgBranchName = currentBranchName(cwd);
    if (branchName) {
      if (branchName !== orgBranchName) {
        checkout(cwd, branchName, {
          createBranchIfNotExists: false,
          switchBranchWhenExists: true,
          fetchBeforeCheckout: true,
        });
      }
    } else {
      branchName = orgBranchName;
    }
    const backupBranchName = `backup/${branchName}-${dateformat(new Date(), 'yyyy-mm-dd-HH-MM-ss')}`;
    Helpers.log(
      `[taon-helpers][backupBranch] Creating backup branch: ${backupBranchName} in repo: ${cwd}`,
    );
    checkout(cwd, backupBranchName, { createBranchIfNotExists: true });
    Helpers.log(
      `[taon-helpers][backupBranch] Backup branch created and pushed: ${backupBranchName}`,
    );
    checkout(cwd, orgBranchName, {
      createBranchIfNotExists: false,
      switchBranchWhenExists: true,
    });
    return backupBranchName;
    //#endregion
    //#endregion
  };
  //#endregion

  //#region hard sync with remote
  export const hardSyncWithRemote = async (
    cwd: string,
    options: {
      remoteName?: string;
      branchName?: string;
      throwErrors?: boolean;
    } = {},
  ): Promise<'synced' | 'skipped'> => {
    //#region @backendFunc

    const {
      remoteName: remote = 'origin',
      branchName: expectedBranch,
      throwErrors = false,
    } = options || {};

    //#region helpers

    const git = (...args: string[]): string =>
      child_process
        .execFileSync('git', args, {
          cwd,
          encoding: 'utf8',
          stdio: ['inherit', 'pipe', 'pipe'],
        })
        .trim();

    const gitPathExists = (name: string): boolean =>
      fse.existsSync(path.resolve(cwd, git('rev-parse', '--git-path', name)));

    const isBusy = (): boolean =>
      [
        'rebase-merge',
        'rebase-apply',
        'MERGE_HEAD',
        'CHERRY_PICK_HEAD',
        'REVERT_HEAD',
        'BISECT_LOG',
        'sequencer',
      ].some(gitPathExists);

    const isDirty = (): boolean =>
      !!git(
        'status',
        '--porcelain',
        '--untracked-files=normal',
        '--ignore-submodules=none',
      );

    const checkState = (expectedBranch: string, expectedHead: string): void => {
      if (isBusy()) {
        throw new Error('Repository is in a temporary Git operation.');
      }

      if (git('branch', '--show-current') !== expectedBranch) {
        throw new Error('Current branch changed during synchronization.');
      }

      if (git('rev-parse', '--verify', 'HEAD') !== expectedHead) {
        throw new Error('HEAD changed during synchronization.');
      }

      if (isDirty()) {
        throw new Error('Repository has uncommitted changes.');
      }
    };

    const getErrorMessage = (error: any): string =>
      error?.stderr?.toString()?.trim() || error?.message || String(error);

    //#endregion

    let forceApprovedFor: string | undefined;

    while (true) {
      let noCommonCommit = false;
      let shallowRepository = false;
      let currentSyncKey: string | undefined;

      try {
        //#region validate repository

        if (git('rev-parse', '--is-inside-work-tree') !== 'true') {
          throw new Error('Not a Git working tree.');
        }

        if (isBusy()) {
          throw new Error('Repository is in a temporary Git operation.');
        }

        const branch = git('branch', '--show-current');

        if (!branch) {
          throw new Error('Repository is in detached HEAD state.');
        }

        if (expectedBranch && expectedBranch !== branch) {
          throw new Error(
            `Expected branch "${expectedBranch}", ` +
              `but current branch is "${branch}".`,
          );
        }

        const head = git('rev-parse', '--verify', 'HEAD');

        checkState(branch, head);

        //#endregion

        //#region fetch remote

        git('remote', 'get-url', '--', remote);

        const target = `refs/remotes/${remote}/${branch}`;

        Helpers.info(`[hardSyncWithRemote] Fetching ${remote}/${branch}...`);

        git(
          'fetch',
          '--tags',
          '--no-recurse-submodules',
          '--',
          remote,
          `+refs/heads/${branch}:${target}`,
        );

        const tip = git('rev-parse', '--verify', `${target}^{commit}`);

        checkState(branch, head);

        if (head === tip) {
          Helpers.info(`[hardSyncWithRemote] Already synchronized: ${cwd}`);

          return 'synced';
        }

        //#endregion

        //#region find common commit

        const result = child_process.spawnSync(
          'git',
          ['merge-base', head, tip],
          {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );

        if (result.error) {
          throw result.error;
        }

        if (result.status !== 0 && result.status !== 1) {
          throw new Error(
            result.stderr?.trim() ||
              `git merge-base failed (status ${result.status})`,
          );
        }

        let base = result.stdout.trim();

        currentSyncKey = JSON.stringify([remote, branch, head, tip]);

        if (result.status === 1) {
          shallowRepository =
            git('rev-parse', '--is-shallow-repository') === 'true';

          if (shallowRepository) {
            throw new Error(
              'Cannot find common commit because Git history ' +
                'may be incomplete (shallow repository).',
            );
          }

          noCommonCommit = true;

          if (forceApprovedFor !== currentSyncKey) {
            throw new Error(
              `No common commit between HEAD and ${remote}/${branch}.`,
            );
          }

          base = tip;
        }

        if (!base) {
          throw new Error('Missing merge base.');
        }

        // Force approval is valid for one attempt only.
        forceApprovedFor = undefined;

        //#endregion

        //#region synchronize repository

        checkState(branch, head);

        if (head !== base) {
          const backup = `refs/taon/backups/${branch}/${head}`;

          git('update-ref', backup, head);

          Helpers.info(`[hardSyncWithRemote] Saved previous HEAD:\n${backup}`);

          checkState(branch, head);

          Helpers.info(`[hardSyncWithRemote] Resetting to ${base}`);

          git('reset', '--hard', base);
        }

        // Fetch is already completed.
        // No additional git pull or rebase is necessary.
        checkState(branch, base);

        if (base !== tip) {
          git('merge', '--ff-only', '--no-overwrite-ignore', tip);
        }

        checkState(branch, tip);

        Helpers.info(`[hardSyncWithRemote] Successfully synchronized:\n${cwd}`);

        return 'synced';

        //#endregion
      } catch (error) {
        //#region handle synchronization error

        forceApprovedFor = undefined;

        if (throwErrors) {
          throw error;
        }

        Helpers.warn(
          `[hardSyncWithRemote] Cannot synchronize repository:\n` +
            `${cwd}\n\n` +
            `${getErrorMessage(error)}`,
        );

        if (
          global['taonNonInteractive'] ||
          !process.stdin.isTTY ||
          !process.stdout.isTTY
        ) {
          Helpers.warn(`[hardSyncWithRemote] Skipping repository: ${cwd}`);

          return 'skipped';
        }

        //#endregion

        //#region recovery menu

        type RecoveryAction =
          | 'again'
          | 'openInVscode'
          | 'abortGitTemporaryOperations'
          | 'stash'
          | 'unshallow'
          | 'force'
          | 'skip'
          | 'exit';

        const choices: Partial<Record<RecoveryAction, { name: string }>> = {
          again: {
            name: 'Try hard sync again',
          },
          openInVscode: {
            name: 'Open repository in VSCode and retry',
          },
          abortGitTemporaryOperations: {
            name: 'Abort temporary Git operations and retry',
          },
          stash: {
            name: 'Stash local changes and retry',
          },
        };

        if (shallowRepository) {
          choices.unshallow = {
            name: 'Download complete Git history and retry',
          };
        }

        if (noCommonCommit) {
          choices.force = {
            name: 'Force sync and replace local commit history',
          };
        }

        choices.skip = {
          name: 'Skip this repository',
        };

        choices.exit = {
          name: 'Exit process',
        };

        let action: RecoveryAction;

        try {
          action = await UtilsTerminal.select<RecoveryAction>({
            question: `What to do with "${path.basename(cwd)}"?`,
            choices,
          });
        } catch (menuError) {
          Helpers.warn(getErrorMessage(menuError));
          return 'skipped';
        }

        //#endregion

        //#region execute recovery action

        try {
          switch (action) {
            case 'again': {
              break;
            }

            case 'openInVscode': {
              await UtilsVSCode.openFolder(cwd);

              await UtilsTerminal.pressAnyKeyToContinueAsync({
                message:
                  'Fix your repository and press any key ' +
                  'to try hard sync again...',
              });

              break;
            }

            case 'abortGitTemporaryOperations': {
              abortAllGitTemporaryOperations(cwd);

              if (isBusy()) {
                Helpers.warn('Some temporary Git operations are still active.');
              }

              break;
            }

            case 'stash': {
              if (isBusy()) {
                Helpers.warn('Abort temporary Git operations before stashing.');

                break;
              }

              git(
                'stash',
                'push',
                '--include-untracked',
                '-m',
                `Taon hard sync backup ${new Date().toISOString()}`,
              );

              Helpers.info('Local changes saved in Git stash.');

              break;
            }

            case 'unshallow': {
              git(
                'fetch',
                '--unshallow',
                '--no-recurse-submodules',
                '--',
                remote,
              );

              break;
            }

            case 'force': {
              forceApprovedFor = currentSyncKey;
              break;
            }

            case 'skip': {
              Helpers.warn(`[hardSyncWithRemote] Skipping repository: ${cwd}`);

              return 'skipped';
            }

            case 'exit': {
              process.exit(0);
            }

            default: {
              return 'skipped';
            }
          }
        } catch (recoveryError) {
          Helpers.warn(
            `[hardSyncWithRemote] Recovery action failed:\n` +
              `${getErrorMessage(recoveryError)}`,
          );
        }

        //#endregion

        // Always start from the beginning.
        // Recalculate branch, HEAD, remote tip and merge base.
        continue;
      }
    }

    //#endregion
  };
  //#endregion
}
