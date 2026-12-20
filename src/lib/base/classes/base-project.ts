//#region import
import { config, dotTaonFolder, Helpers, taonPackageName } from 'tnp-core/src';
import { UtilsOs, UtilsTerminal } from 'tnp-core/src';
import { CoreModels } from 'tnp-core/src';
import { CLI } from 'tnp-core/src';
import { path, crossPlatformPath } from 'tnp-core/src';
import { fse, chalk } from 'tnp-core/src';
import { _ } from 'tnp-core/src';
import { Utils } from 'tnp-core/src';
import { CommandOutputOptions, ProcessStartOptions } from 'tnp-core/src';

import { BaseNodeModules } from '../../base/classes/base-node-modules';
import { BasePackageJson } from '../../base/classes/base-package-json';
import { CoreProject } from '../../base/core-project';
import { LinkedProject } from '../../base/linked-project';
import { HelpersTaon, UtilsTaonWorker, UtilsVSCode } from '../../index';
import {
  BaseProjectType,
  CommandActionType,
  PushProcessOptions,
} from '../../models';
import { UtilsGit } from '../../utils-git';
import { UtilsTypescript } from '../../utils-typescript'; // @esmRemove

import type { BaseDocker } from './base-docker';
import { BaseFileFoldersOperations } from './base-file-folders-operations';
import { BaseGit } from './base-git';
import { BaseIgnoreHideHelpers } from './base-ignore-hide';
import { BaseJavaJdk } from './base-java-jdk';
import type { BaseLibraryBuild } from './base-library-build';
import { BaseLinkedProjects } from './base-linked-projects';
import { BaseLinter } from './base-linter';
import { BaseNpmHelpers } from './base-npm-helpers';
import { BaseProjectResolver } from './base-project-resolver';
import { BaseQuickFixes } from './base-quick-fixes';
import { BaseReleaseProcess } from './base-release-process';
import { BaseStaticPages } from './base-static-pages';
import { BaseVscodeHelpers } from './base-vscode';
//#endregion

export abstract class BaseProject<
  PROJECT extends BaseProject<any, any> = BaseProject<any, any>,
  TYPE = BaseProjectType,
> {
  //#region static

  //#region static / instance of resovle
  static ins = new BaseProjectResolver<BaseProject>(BaseProject, () => 'taon');
  //#endregion

  //#endregion

  //#region fields
  public cache: any = {};

  public static cache: any = {};

  public get globalCache(): any {
    return BaseProject.cache;
  }

  readonly type: TYPE | string = 'unknow';

  /**
   * resolve instance
   */
  abstract readonly ins: BaseProjectResolver<PROJECT>;

  /**
   * Unique free port for project instance
   * only available after executing *this.assignFreePort()*
   */
  readonly port: string;

  public libraryBuild?: BaseLibraryBuild<BaseProject>;

  public npmHelpers?: BaseNpmHelpers;

  public fileFoldersOperations?: BaseFileFoldersOperations;

  get packageJson(): Partial<BasePackageJson> {
    return this.npmHelpers.packageJson;
  }

  get nodeModules(): Partial<BaseNodeModules> {
    return this.npmHelpers.nodeModules;
  }

  public linkedProjects?: BaseLinkedProjects;

  public vsCodeHelpers?: BaseVscodeHelpers;

  public releaseProcess?: BaseReleaseProcess;

  public git?: BaseGit;

  public linter?: BaseLinter;

  public ignoreHide: BaseIgnoreHideHelpers;

  public quickFixes?: BaseQuickFixes;

  public staticPages?: BaseStaticPages;

  public javaJdk?: BaseJavaJdk;

  public docker?: BaseDocker;
  //#endregion

  private __location: string;

  get location(): string {
    return this.__location;
  }

  set location(v: string) {
    this.__location = crossPlatformPath(v);
  }

  //#region constructor

  //#region @backend
  // @ts-ignore
  constructor(
    /**
     * doesn't need to be real path -> can be link
     */
    location: string,
  ) {
    this.location = location;
    // console.log('location', location);
    // console.log('this.location', this.location);
    //#region @backend
    // @ts-ignore
    this.libraryBuild = new (require('./base-library-build')
      .BaseLibraryBuild as typeof BaseLibraryBuild)(this as any);

    this.npmHelpers = new (require('./base-npm-helpers')
      .BaseNpmHelpers as typeof BaseNpmHelpers)(this as any);

    this.linkedProjects = new (require('./base-linked-projects')
      .BaseLinkedProjects as typeof BaseLinkedProjects)(this as any);

    this.fileFoldersOperations = new (require('./base-file-folders-operations')
      .BaseFileFoldersOperations as typeof BaseFileFoldersOperations)(
      this as any,
    );

    this.git = new (require('./base-git').BaseGit as typeof BaseGit)(
      this as any,
    );

    this.linter = new (require('./base-linter')
      .BaseLinter as typeof BaseLinter)(this as any);

    this.ignoreHide = new (require('./base-ignore-hide')
      .BaseIgnoreHideHelpers as typeof BaseIgnoreHideHelpers)(this as any);

    this.javaJdk = new (require('./base-java-jdk')
      .BaseJavaJdk as typeof BaseJavaJdk)(this as any);

    this.docker = new (require('./base-docker')
      .BaseDocker as typeof BaseDocker)(this as any);

    this.vsCodeHelpers = new (require('./base-vscode')
      .BaseVscodeHelpers as typeof BaseVscodeHelpers)(this as any);

    this.staticPages = new (require('./base-static-pages')
      .BaseStaticPages as typeof BaseStaticPages)(this as any);

    this.releaseProcess = new (require('./base-release-process')
      .BaseReleaseProcess as typeof BaseReleaseProcess)(this as any);
    //#endregion
  }
  //#endregion

  //#endregion

  //#region methods & getters / is monorepo
  /**
   * TODO move this to framework
   * Linked projects are actual inside repo
   * not in separated folders/git sub repos
   */
  get isMonorepo(): boolean {
    return false;
  }
  //#endregion

  //#region getters & methods / order core projects
  protected orderCoreProjects(coreProjects: CoreProject[]): CoreProject[] {
    const projectMap = new Map<CoreProject, CoreProject[]>();

    // Initialize the project map
    for (const project of coreProjects) {
      projectMap.set(project, []);
    }

    // Populate the project map with dependencies
    for (const project of coreProjects) {
      if (!projectMap.has(project.extends)) {
        projectMap.set(project.extends, []);
      }
      projectMap.get(project.extends)!.push(project);
    }

    const orderedProjects: CoreProject[] = [];
    const visited = new Set<CoreProject>();

    const visit = (project: CoreProject) => {
      if (!visited.has(project)) {
        visited.add(project);
        const dependencies = projectMap.get(project);
        if (dependencies) {
          for (const dep of dependencies) {
            visit(dep);
          }
        }
        orderedProjects.push(project);
      }
    };

    // Visit each project
    for (const project of coreProjects) {
      visit(project);
    }

    return orderedProjects.reverse();
  }
  //#endregion

  //#region methods & getters / core

  get core(): CoreProject {
    if (!_.isUndefined(this.cache['core'])) {
      return this.cache['core'];
    }
    // Helpers.taskStarted(`Detecting core project for ${this.genericName}`);
    let coreProjects = CoreProject.coreProjects.filter(p =>
      p.recognizedFn(this as any),
    );
    coreProjects = this.orderCoreProjects(coreProjects);
    // Helpers.taskDone(`Core project detected for ${this.genericName}`);
    // console.log('CoreProject.coreProjects', CoreProject.coreProjects.map(c => c.name));
    this.cache['core'] = _.first(coreProjects);
    return this.cache['core'];
  }
  //#endregion

  //#region getters & methods / link project exited
  get linkedProjectsExisted(): PROJECT[] {
    //#region @backendFunc
    return this.linkedProjects.linkedProjects
      .map(f => {
        const proj = this.ins.From(this.pathFor(f.relativeClonePath));
        return proj;
      })
      .filter(f => !!f);
    //#endregion
  }
  //#endregion

  //#region methods & getters / set type
  public setType(type: TYPE) {
    // @ts-ignore
    this.type = type;
  }
  //#endregion

  //#region methods & getters / type is
  public typeIs(...types: TYPE[]) {
    return this.type && types.includes(this.type as any);
  }
  //#endregion

  //#region methods & getters / type is not
  public typeIsNot(...types: TYPE[]) {
    return !this.typeIs(...types);
  }
  //#endregion

  //#region methods & getters / basename
  /**
   * project folder basename
   */
  get basename(): string {
    //#region @websqlFunc
    return path.basename(this.location);
    //#endregion
  }
  //#endregion

  //#region methods & getters / parent basename
  /**
   * project folder parent basename
   */
  get parentBasename(): string {
    //#region @websqlFunc
    return path.basename(path.dirname(this.location));
    //#endregion
  }
  //#endregion

  //#region methods & getters / name
  /**
   * name from package.json
   */
  get name(): string {
    return this.packageJson?.name || this.nameFromPomXML;
  }

  get nameForCli(): string {
    return this.name?.endsWith('-cli') ? this.name : `${this.name}-cli`;
  }

  get nameForNpmPackage(): string {
    return this.name;
  }

  get nameFromPomXML(): string {
    const artifactIdPattern = /<artifactId>([^<]+)<\/artifactId>/;
    const match = (this.readFile('pom.xml') || '').match(artifactIdPattern);
    if (match && match[1]) {
      return match[1];
    }
    return '';
  }
  //#endregion

  //#region methods & getters / get folder for possible project chhildrens
  protected getFoldersForPossibleProjectChildren(): string[] {
    //#region @backendFunc
    const isDirectory = source => fse.lstatSync(source).isDirectory();
    const getDirectories = source =>
      fse
        .readdirSync(source)
        .map(name => path.join(source, name))
        .filter(isDirectory);

    let subdirectories = getDirectories(this.location).filter(f => {
      const folderName = path.basename(f);
      return HelpersTaon.checkIfNameAllowedForTaonProj(folderName);
    });

    // if (this.isTnp' && fse.existsSync(path.join(this.location, '../taon-projects'))) {
    //   subdirectories = subdirectories.concat(getDirectories(path.join(this.location, '../taon-projects'))
    //     .filter(f => {
    //       const folderName = path.basename(f);
    //       return Helpers.checkIfNameAllowedForTaonProj(folderName);
    //     }))
    // }'
    return subdirectories;
    //#endregion
  }
  //#endregion

  //#region methods & getters / get all childrens
  protected getAllChildren() {
    //#region @backendFunc
    const subdirectories = this.getFoldersForPossibleProjectChildren();
    let res = subdirectories
      .map(dir => {
        // console.log('child:', dir)
        return this.ins.From(dir);
      })
      .filter(c => !!c);
    return res;
    //#endregion
  }
  //#endregion

  //#region methods & getters / children
  /**
   * alias to getAllChildren
   */
  get children(): PROJECT[] {
    //#region @websqlFunc
    return this.getAllChildren();
    //#endregion
  }
  //#endregion

  //#region methods & getters / get child
  getChildBy(nameOrBasename: string, errors = true): PROJECT {
    //#region @websqlFunc
    const c = this.children.find(
      c => c.name === nameOrBasename || c.basename === nameOrBasename,
    );
    if (errors && !c) {
      // TODO @LAST FIX THIS FOR DEEEP ARGGUMENTS
      Helpers.warn(
        `Project doesnt contain child with name or basename: ${nameOrBasename}`,
      );
    }
    return c;
    //#endregion
  }
  //#endregion

  //#region methods & getters / parent
  get parent(): PROJECT {
    //#region @websqlFunc
    let location = this.location;
    const absExternalPathToChildren = this.pathFor([
      dotTaonFolder,
      CoreModels.parentLocation,
    ]);
    if (Helpers.exists(absExternalPathToChildren)) {
      const externalLocation = Helpers.readFile(absExternalPathToChildren);
      if (externalLocation && Helpers.exists(externalLocation)) {
        return this.ins.From(externalLocation);
      }
    }
    if (!_.isString(location) || location.trim() === '') {
      return void 0;
    }
    return this.ins.From(path.join(location, '..'));
    //#endregion
  }
  //#endregion

  //#region methods & getters / parent
  get nearestParent(): PROJECT {
    //#region @websqlFunc
    if (this.cache['nearestParent']) {
      return this.cache['nearestParent'];
    }
    const nearestParent = this.ins.nearestTo([this.location, '..']) as PROJECT;
    if (nearestParent) {
      // console.log(`
      //   nearest parent for ${this.genericName} is ${nearestParent.genericName}

      //   `);
      this.cache['nearestParent'] = nearestParent;
    }
    return nearestParent;
    //#endregion
  }
  //#endregion

  //#region methods & getters / grandpa
  get grandpa(): PROJECT {
    //#region @websqlFunc
    if (!_.isString(this.location) || this.location.trim() === '') {
      return void 0;
    }
    const grandpa = this.ins.From(path.join(this.location, '..', '..'));
    return grandpa;
    //#endregion
  }
  //#endregion

  //#region methods & getters / generic name
  get allNpmPackagesNames(): string[] {
    return [this.name];
  }

  get titleBarName(): string {
    const allPackagesNames =
      this.allNpmPackagesNames.filter(f => f !== this.basename).length === 0
        ? ''
        : `(${this.allNpmPackagesNames.filter(f => f !== this.basename).join(',')})`;

    // if (this.parent) {
    //   return (
    //     `${path.basename(path.dirname(this.parent.location))}/${this.parent.name}/` +
    //     `${this.basename} ${allPackagesNames} [ \${activeEditorShort} ]`
    //   );
    // }
    return (
      (this.parent ? `${path.basename(path.dirname(this.location))}/` : '') +
      `${this.basename} (${allPackagesNames}) [ \${activeEditorShort}]`
    );
  }

  get genericName() {
    //#region @websqlFunc
    if (!_.isUndefined(this.cache['genericName'])) {
      return this.cache['genericName'];
    }
    let nameFromPackageJson = this.name;

    //#region @backend
    nameFromPackageJson = `${chalk.bold.gray(this.name)}`;
    //#endregion

    const sliceMinus = 8;
    const shortPath =
      '/' +
      crossPlatformPath(this.location)
        .split('/')
        .slice(-1 * sliceMinus)
        .join('/');

    const result =
      (shortPath.includes(crossPlatformPath(this.location)) ? '/' : '(..)') +
      this.checkAndBoldenPath(this.location)
        .split('/')
        .slice(-1 * sliceMinus)
        .join('/') +
      `(${nameFromPackageJson})`;

    this.cache['genericName'] = result.replace(/\/\//g, '/');
    return this.cache['genericName'];
    //#endregion
  }
  //#endregion

  //#region methods & getters / check and bolden path
  private checkAndBoldenPath(fullPath: string) {
    const parts = fullPath.split('/');

    const result = parts.map((part, index) => {
      const pathTocheck = parts.slice(0, index + 1).join('/');
      // console.log('pathTocheck', pathTocheck);

      //#region @backend
      if (this.ins.From(pathTocheck)) {
        return chalk.underline.italic.bold(part);
      }
      //#endregion

      return part;
    });

    return result.join('/');
  }
  //#endregion

  //#region methods & getters / path exits
  /**
   * same has project.hasFile();
   */
  pathExists(relativePath: string | string[]): boolean {
    return this.hasFile(relativePath);
  }
  //#endregion

  //#region methods & getters / has file
  /**
   * same as project.pathExists();
   */
  hasFile(relativePath: string | string[]): boolean {
    //#region @backendFunc
    // TODO prevent absolute path
    return Helpers.exists(this.pathFor(relativePath));
    //#endregion
  }

  hasFolder(relativePath: string | string[]): boolean {
    //#region @backendFunc
    return (
      Helpers.exists(this.pathFor(relativePath)) &&
      fse.lstatSync(this.pathFor(relativePath)).isDirectory()
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / relative
  /**
   * Function will return relative path from project location
   */
  relative(absoultePath: string) {
    return crossPlatformPath(
      path.relative(
        crossPlatformPath(this.location),
        crossPlatformPath(absoultePath),
      ),
    );
  }
  //#endregion

  //#region methods & getters / create folder
  /**
   *
   * @param relativePath
   * @param override it will remove ex
   */
  createFolder(
    relativePath: string | string[],
    options?: {
      override?: boolean;
    },
  ) {
    //#region @backendFunc
    const { override } = options || {};
    try {
      fse.unlinkSync(this.pathFor(relativePath));
    } catch (error) {}
    if (this.hasFolder(relativePath)) {
      if (override) {
        this.remove(relativePath, true);
      }
      return;
    }
    fse.mkdirSync(this.pathFor(relativePath), { recursive: true });
    //#endregion
  }
  //#endregion

  //#region methods & getters / format file(s) with prettier
  formatFile(specificRelativePath: string | string[]) {
    //#region @backendFunc
    //#region @esmRemove
    const absPathToFile = this.pathFor(specificRelativePath);
    UtilsTypescript.formatFile(absPathToFile);
    //#endregion
    //#endregion
  }

  formatAllFiles() {
    //#region @backendFunc
    //#region @esmRemove
    Helpers.info(`Formatting all files in with prettier ${this.genericName}`);
    UtilsTypescript.formatAllFilesInsideFolder(this.location);
    //#endregion
    //#endregion
  }
  //#endregion

  //#region methods & getters / contains file
  /**
   * same as project.pathhasFileExists();
   * but with path.resolve
   */
  containsFile(fileRelativeToProjectPath: string) {
    const fullPath = path.resolve(
      path.join(this.location, fileRelativeToProjectPath),
    );
    return Helpers.exists(fullPath);
  }
  //#endregion

  //#region methods & getters / path for
  /**
   * absolute path:
   * concated project location with relative path
   */
  pathFor(relativePath: string | string[]) {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    if (path.isAbsolute(relativePath)) {
      Helpers.error(`Cannot join relative path with absolute: ${relativePath}`);
    }
    return crossPlatformPath([this.location, relativePath]);
    //#endregion
  }
  //#endregion

  //#region methods & getters / write json
  writeJson(relativePath: string, json: object) {
    //#region @backendFunc
    if (path.isAbsolute(relativePath)) {
      Helpers.error(`Cannot join relative path with absolute: ${relativePath}`);
    }
    Helpers.writeJson(crossPlatformPath([this.location, relativePath]), json);
    //#endregion
  }
  //#endregion

  //#region methods & getters / write json
  writeJsonC(relativePath: string, json: object) {
    //#region @backendFunc
    if (path.isAbsolute(relativePath)) {
      Helpers.error(`Cannot join relative path with absolute: ${relativePath}`);
    }
    Helpers.writeJsonC(crossPlatformPath([this.location, relativePath]), json);
    //#endregion
  }
  //#endregion

  //#region methods & getters / run
  /**
   * @deprecated us execute instead
   * use output from or more preciese crafted api
   */
  run(command: string, options?: Omit<CoreModels.RunOptions, 'cwd'>) {
    let opt: CoreModels.RunOptions;

    //#region @backend
    options = (_.cloneDeep(options) as CoreModels.RunOptions) || {};
    Helpers.log(`command: ${command}`);

    if (_.isUndefined(options.showCommand)) {
      options.showCommand = false;
    }
    opt = options as CoreModels.RunOptions;
    if (!opt.cwd) {
      opt.cwd = this.location;
    }
    if (opt.showCommand) {
      Helpers.info(
        `[${CLI.chalk.underline('Executing shell command')}]  "${command}" in [${opt.cwd}]`,
      );
    } else {
      Helpers.log(
        `[${CLI.chalk.underline('Executing shell command')}]  "${command}" in [${opt.cwd}]`,
      );
    }
    //#endregion

    return Helpers.run(command, opt);
  }
  //#endregion

  /**
   * Open project location (or relative path to folder inside project)
   * in default editor
   */
  async openInEditor(
    relativePath?: string,
    specyficEditor?: UtilsOs.Editor,
  ): Promise<void> {
    //#region @backendFunc
    await UtilsVSCode.openFolder(
      relativePath ? this.pathFor(relativePath) : this.location,
      specyficEditor,
    );
    //#endregion
  }

  //#region methods & getters / execute
  /**
   * same as run but async
   */
  public async execute(
    command: string,
    options?: Partial<ProcessStartOptions> & { showCommand?: boolean },
  ): Promise<any> {
    //#region @backendFunc
    options = options || ({} as any);
    if (_.isUndefined(options.showCommand)) {
      options.showCommand = true;
    }
    if (!options) {
      options = {} as any;
    }
    const cwd = this.location;
    if (options.showCommand) {
      Helpers.logInfo(
        `[${CLI.chalk.underline('Executing shell command')}]  "${command}" in [${cwd}]`,
      );
    } else {
      Helpers.log(
        `[${CLI.chalk.underline('Executing shell command')}]  "${command}" in [${cwd}]`,
      );
    }
    return await Helpers.execute(command, cwd, options as any);
    //#endregion
  }
  //#endregion

  //#region methods & getters / try run sync command
  /**
   * try run but continue when it fails
   * @param command
   * @param options
   * @returns
   */
  tryRunSync(
    command: string,

    //#region @backend
    options?: Omit<CoreModels.RunOptions, 'cwd'>,
    //#endregion
  ): void {
    //#region @backendFunc
    try {
      this.run(command, options).sync();
    } catch (error) {
      Helpers.warn(`Not able to execute: ${command}`);
    }
    //#endregion
  }
  //#endregion

  //#region methods & getters / output from command
  outputFrom(
    command: string,

    //#region @backend
    options?: CommandOutputOptions,
    //#endregion
  ) {
    //#region @backendFunc
    return Helpers.commandOutputAsString(command, this.location, options);
    //#endregion
  }
  //#endregion

  //#region methods & getters / remove file
  removeFile(fileRelativeToProjectPath: string | string[]): void {
    //#region @backendFunc
    fileRelativeToProjectPath = crossPlatformPath(fileRelativeToProjectPath);
    const fullPath = path.resolve(
      crossPlatformPath([this.location, fileRelativeToProjectPath]),
    );
    return Helpers.removeFileIfExists(fullPath);
    //#endregion
  }
  //#endregion

  //#region methods & getters / read file
  readFile(fileRelativeToProjectPath: string | string[]): string {
    //#region @backendFunc
    fileRelativeToProjectPath = crossPlatformPath(fileRelativeToProjectPath);
    const fullPath = path.resolve(
      crossPlatformPath([this.location, fileRelativeToProjectPath]),
    );
    // console.log('fullPath', fullPath);
    return Helpers.readFile(fullPath);
    //#endregion
  }
  //#endregion

  //#region methods & getters / read file
  /**
   * read json file
   * handle all json files
   * jsonc, json5 , json
   * @param fileRelativeToProjectPath
   * @returns
   */
  readJson<T = {}>(fileRelativeToProjectPath: string | string[]): T {
    //#region @backendFunc
    const fullPath = crossPlatformPath(
      path.resolve(this.location, crossPlatformPath(fileRelativeToProjectPath)),
    );
    return Helpers.readJson5(fullPath);
    //#endregion
  }
  //#endregion

  //#region methods & getters / copy files or folders
  /**
   * @deprecated TODO replace whit with create copyFileTo function

   * copy files or folders from
   * project to destination
   */
  copy(filesOrFolderRelativePathes: string[]): {
    to: (destination: string | string[]) => void;
  } {
    return {
      to: (destination: string | string[]): void => {
        //#region @backendFunc
        destination = crossPlatformPath(destination);
        for (
          let index = 0;
          index < filesOrFolderRelativePathes.length;
          index++
        ) {
          const source = this.pathFor(filesOrFolderRelativePathes[index]);
          const dest = crossPlatformPath([
            destination,
            filesOrFolderRelativePathes[index],
          ]);
          if (Helpers.isFolder(source)) {
            HelpersTaon.copy(source, dest, { recursive: true });
          } else {
            HelpersTaon.copyFile(source, dest);
          }
        }
        //#endregion
      },
    };
  }
  //#endregion

  //#region methods & getters / remove (fiel or folder)
  remove(relativePath: string | string[], exactPath = true) {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    relativePath = relativePath.replace(/^\//, '');
    if (path.basename(relativePath) === config.folder.node_modules) {
      Helpers.info('Removing node_modules folder...');
    }
    Helpers.remove([this.location, relativePath], exactPath);
    //#endregion
  }
  //#endregion

  //#region methods & getters / remove folder by relative path
  removeFolderByRelativePath(relativePathToFolder: string) {
    //#region @backend
    relativePathToFolder = relativePathToFolder.replace(/^\//, '');
    const location = this.location;
    const p = path.join(location, relativePathToFolder);
    Helpers.remove(p, true);
    //#endregion
  }
  //#endregion

  get isAngularLib() {
    //#region @backendFunc
    if (this.hasFile('ng-package.json')) {
      return true;
    }
    const angularJson =
      this.parent?.readJson<any>('angular.json') || ({} as any);

    const projects = angularJson?.projects || {};
    if (projects && projects[this.basename]?.projectType === 'library') {
      return true;
    }
    return false;
    //#endregion
  }

  async refreshChildrenProjects(options?: {
    askUserAboutUpdate?: boolean;
  }): Promise<void> {
    //#region @backendFunc
    options = options || {};
    const linkedProjects = LinkedProject.detect(this.location, {
      checkAlsoNonRepos: true,
    }).filter(linkedProj =>
      this.ins.From([this.location, linkedProj.relativeClonePath]),
    );

    if (
      options.askUserAboutUpdate
        ? await Helpers.questionYesNo(`

    Detected projects:
${linkedProjects.map(l => `- ${l.relativeClonePath}`).join('\n')}

Would you like to update current project configuration?`)
        : true
    ) {
      const { prefix, resetOnlyChildren, skipRecrusivePush } =
        this.linkedProjects.getLinkedProjectsConfig();
      this.linkedProjects.setLinkedProjectsConfig({
        projects: [],
        prefix,
        resetOnlyChildren,
        skipRecrusivePush,
      });

      this.linkedProjects.addLinkedProjects(
        linkedProjects.map(c => {
          c.repoUrl = UtilsGit.originSshToHttp(c.repoUrl);
          return c;
        }),
        { skipFormat: true },
      );
      this.linkedProjects.formatConfigFile();
    }
    await this.init();
    Helpers.info(`Linked projects updated`);
    //#endregion
  }

  //#region methods & getters / get unique for task
  protected getUniqueForTask(task: string): string {
    return UtilsTaonWorker.getUniqueForTask(task, this.location);
  }
  //#endregion

  //#region methods & getters / register and assign port
  public async registerAndAssignPort(
    taskName: string,
    options: { startFrom?: number } = {},
  ): Promise<number> {
    //#region @backendFunc
    taskName = this.getUniqueForTask(taskName);
    options = options || ({} as any);
    // console.log('taskNmae', taskName);
    const ctrl = await this.ins.portsWorker.getRemoteControllerFor({
      methodOptions: {
        calledFrom: `${taskName} -> registerAndAssignPort`,
        // skipWaitingForWorkerProcessPortToBeSaved: true,
      },
    });
    const showErrorAfterAttempts = 3;
    let attempts = 0;
    while (true) {
      attempts++;
      try {
        const data = await ctrl
          .registerAndAssignPort(
            encodeURIComponent(taskName),
            _.isNumber(options.startFrom) ? options.startFrom : void 0,
          )
          .request();
        return data.body.json.port;
      } catch (error) {
        if (config.frameworkName === taonPackageName) {
          console.log(error);
        }
        Helpers.logWarn(
          `[${config.frameworkName}-helpers] Error while registering port for task "${taskName}":`,
        );
        const errorMsg = `[${config.frameworkName}-helpers] Retrying to assign port for task "${taskName}"...`;
        if (attempts >= showErrorAfterAttempts) {
          Helpers.warn(errorMsg);
        } else {
          Helpers.logWarn(errorMsg);
        }
        // Helpers.logError(error, true, true);

        await UtilsTerminal.wait(2);
      }
    }

    //#endregion
  }
  //#endregion

  //#region methods & getters / assign free port to project instance
  /**
   * @deprecated use this.registerAndAssignPort() or Utils.getFreePort() instead
   */
  async assignFreePort(startFrom: number = 4200): Promise<number> {
    //#region @backendFunc
    return Utils.getFreePort({ startFrom });
    //#endregion
  }
  //#endregion

  //#region methods & getters / define property
  /**
   * Purpose: not initializing all classes at the beginning
   * Only for BaseFeatureForProject class
   */
  defineProperty<PROJECT>(
    variableName: keyof PROJECT,
    classFn: Function,
    options?: {
      customInstanceReturn?: () => object;
    },
  ) {
    //#region @backendFunc
    const { customInstanceReturn } = options || {};
    const that = this;

    // @ts-ignore
    const prefixedName = `__${variableName}`;
    Object.defineProperty(this, variableName, {
      get: function () {
        if (!that[prefixedName]) {
          if (typeof classFn === 'function') {
            if (!!customInstanceReturn) {
              that[prefixedName] = customInstanceReturn();
            } else {
              that[prefixedName] = new (classFn as any)(that);
            }
          } else {
            Helpers.warn(
              `[taon-helpers] Cannot create dynamic instance of class "${_.kebabCase(prefixedName.replace('__', ''))}".`,
            );
          }
          // }
        }
        return that[prefixedName];
      },
      set: function (v) {
        that[prefixedName] = v;
      },
    });
    //#endregion
  }
  //#endregion

  //#region methods & getters / filter only copy
  /**
   * fs.copy option filter function for copying only selected folders from project
   */
  filterOnlyCopy(basePathFoldersOnlyToInclude: string[]) {
    //#region @backendFunc
    return HelpersTaon.filterOnlyCopy(
      basePathFoldersOnlyToInclude,
      this.location,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / filter don't copy
  /**
   * fs.copy option filter function for copying only not selected folders from project
   */
  filterDontCopy(basePathFoldersTosSkip: string[]) {
    //#region @backendFunc
    return HelpersTaon.filterDontCopy(basePathFoldersTosSkip, this.location);
    //#endregion
  }
  //#endregion

  //#region methods & getters / get main branches
  /**
   * main/default hardcoded branches
   */
  getMainBranches(): string[] {
    return ['master', 'develop', 'stage', 'prod', 'test'];
  }
  //#endregion

  //#region methods & getters / use feature in branch name for tests
  useFeatureInBranchNameForTests() {
    return false;
  }
  //#endregion

  //#region methods & getters / reset process
  async resetProcess(
    overrideBranch?: string,
    options?: {
      commandActionType?: CommandActionType;
    },
  ) {
    //#region @backend
    // debugger;
    options = options || {};
    options.commandActionType = options.commandActionType || 'only-this';
    // console.log(`CORE PROJECT BRANCH ${this.name}: ${this.core?.branch}, overrideBranch: ${overrideBranch}`)

    Helpers.taskStarted(`

    Starting reset process for ${this.name || this.basename}

    `);
    this.git._beforeAnyActionOnGitRoot();
    let branchToReset =
      overrideBranch ||
      this.core?.branch ||
      this.git.getDefaultDevelopmentBranch();

    Helpers.info(`fetch data in ${this.genericName}`);

    this.git.fetch();

    Helpers.logInfo(`reseting hard  in ${this.genericName}`);
    this.git.resetHard();
    Helpers.logInfo(
      `checking out branch "${branchToReset}" in ${this.genericName}`,
    );
    this.git.checkout(branchToReset);
    Helpers.logInfo(`pulling current branch in ${this.genericName}`);
    await this.git.pullCurrentBranch({ askToRetry: true });
    Helpers.logInfo(`initing (struct) in ${this.genericName}`);
    try {
      await this.struct();
    } catch (error) {}

    Helpers.taskDone(
      `RESET DONE BRANCH: ${chalk.bold(branchToReset)} in ${this.genericName}`,
    );

    const childCommandActionType =
      options.commandActionType === 'first-level'
        ? 'only-this'
        : options.commandActionType;

    const children = Utils.uniqArray<PROJECT>(
      [
        ...(this.linkedProjects?.linkedProjects || [])
          .map(lp => this.ins.From(this.pathFor([lp.relativeClonePath])))
          .filter(p => !!p),
        ...this.children,
      ],
      'location',
    );

    if (options.commandActionType !== 'only-this') {
      // console.log(`Reseting children ...`);
      for (const child of children) {
        await child.resetProcess(
          child.linkedProjects.resetLinkedProjectsOnlyToCoreBranches()
            ? void 0
            : branchToReset,
          {
            commandActionType: childCommandActionType,
          },
        );
      }
    }

    //#endregion
  }
  //#endregion

  //#region methods & getters / link project to
  linkTo(destPackageLocation: string) {
    //#region @backend
    Helpers.createSymLink(this.location, destPackageLocation);
    //#endregion
  }
  //#endregion

  //#region methods & getters / set value to json
  setValueToJSON(
    relativePath: string | string[],
    lodashGetPath: string,
    value: any,
  ): void {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    HelpersTaon.setValueToJSON(
      this.pathFor(relativePath),
      lodashGetPath,
      value,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / set value to json
  setValueToJSONC(
    relativePath: string | string[],
    lodashGetPath: string,
    value: any,
  ): void {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    HelpersTaon.setValueToJSONC(
      this.pathFor(relativePath),
      lodashGetPath,
      value,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / set value to json
  setValueToJSON5(
    relativePath: string | string[],
    lodashGetPath: string,
    value: any,
  ): void {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    HelpersTaon.setValueToJSONC(
      this.pathFor(relativePath),
      lodashGetPath,
      value,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / get value from json
  getValueFromJSON(
    relativePath: string | string[],
    lodashGetPath: string,
    defaultValue: any = void 0,
  ): any {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    return HelpersTaon.getValueFromJSON(
      this.pathFor(relativePath),
      lodashGetPath,
      defaultValue,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / get value from jsonc
  getValueFromJSONC(
    relativePath: string | string[],
    lodashGetPath: string,
    defaultValue: any = void 0,
  ): any {
    //#region @backendFunc
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    return HelpersTaon.getValueFromJSONC(
      this.pathFor(relativePath),
      lodashGetPath,
      defaultValue,
    );
    //#endregion
  }
  //#endregion

  //#region methods & getters / write file

  writeFile(
    relativePath: string | string[],
    content: string,
    options?: { formatWithPrettier?: boolean },
  ) {
    //#region @backend
    options = options || {};
    if (Array.isArray(relativePath)) {
      relativePath = crossPlatformPath(relativePath);
    }
    Helpers.writeFile([this.location, relativePath], content);
    if (options.formatWithPrettier) {
      this.formatFile(relativePath);
    }
    //#endregion
  }
  //#endregion

  //#region getters & methods / run command and get string
  public runCommandGetString(this: BaseProject, command: string) {
    //#region @backendFunc
    return Helpers.commandOutputAsString(command, this.location, {
      biggerBuffer: false,
    });
    //#endregion
  }
  //#endregion

  //#region getters & methods / to string
  toString = () => {
    return `${this.nameForNpmPackage}=>${this.location}`;
  };
  //#endregion

  //#region getters & methods / find partners names
  get parentsNames() {
    //#region @backendFunc
    return this.findParentsNames();
    //#endregion
  }

  //#region getters & methods / open location
  openLocation(relativeFolderPath: string) {
    //#region @backendFunc
    Helpers.openFolderInFileExplorer(this.pathFor(relativeFolderPath));
    //#endregion
  }
  //#endregion

  private findParentsNames(
    project?: PROJECT,
    parent?: PROJECT,
    result = [],
  ): string[] {
    //#region @backendFunc
    if (!project && !parent) {
      project = this as any;
    }
    if (!project && parent) {
      return result.reverse();
    }
    if (project && project.parent) {
      result.push(project.parent.basename, project.parent.name);
    }
    return this.findParentsNames(project.parent as PROJECT, project, result);
    //#endregion
  }
  //#endregion

  //#region getters & methods / kill all instance
  tryKillAllElectronInstances() {
    //#region @backendFunc
    Helpers.taskStarted('Killing all app instances');
    try {
      if (process.platform === 'win32') {
        Helpers.run(`taskkill /f /im ${this.name}.exe`).sync();
      } else {
        Helpers.run(`fkill -f ${this.name}`).sync();
      }
    } catch (error) {}
    Helpers.taskDone('Done kill all app instances');
    //#endregion
  }
  //#endregion

  //#region getters & methods / init
  /**
   * init project files structure and depedencies
   */
  async init(initOptions?: any) {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / link
  /**
   * globally link npm as package
   */
  async link() {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / struct
  /**
   * init project files structure without depedencies
   */
  async struct(initOptions?: any) {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / build
  /**
   * init and build() project
   */
  async test(testOptions?: any) {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / build
  /**
   * init and build() project
   */
  async build(buildOptions?: any) {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / publish
  /**
   * publish project to npm
   */
  async publish(publishOptions?: CoreModels.NpmPublishOptions): Promise<void> {
    await this.npmHelpers.publishToNpmRegistry(publishOptions);
  }
  //#endregion

  //#region getters & methods / build
  async release(releaseOptions?: any) {
    throw new Error('TODO IMPLEMENT');
  }
  //#endregion

  //#region getters & methods / lint
  /**
   * lint porject
   */
  async lint(lintOptions?: PushProcessOptions) {
    Helpers.info(`

    COMMIT LINT NOT IMPLEMENTED

    `);
  }
  //#endregion

  //#region getters & methods / info
  /**
   * get info about porject
   */
  async info(): Promise<string> {
    //#region @backendFunc
    const proj = this;

    return (
      `

  name: ${proj?.name}
  type: ${proj?.type}
  parent: ${proj?.parent?.genericName || '< none >'}
  core project name: '${proj?.core?.name}'
  embedded project: ${proj?.linkedProjects.embeddedProject?.genericName || '< none >'}
  children (${proj?.children.length}): ${!proj || !proj.children.length ? '< none >' : ''}
${proj?.children.map(c => '+' + c.genericName).join('\n')}

  libraries (${proj?.libraryBuild?.libraries?.length}): ${
    !proj || !proj.libraryBuild?.libraries?.length ? '< none >' : ''
  }
${proj?.libraryBuild?.libraries?.map(c => '+' + c.genericName).join('\n')}
` +
      `
linked porject prefix: "${this.linkedProjects.linkedProjectsPrefix}"

linked projects from json (${this.linkedProjects.linkedProjects?.length || 0}):
${(this.linkedProjects.linkedProjects || [])
  .map(c => {
    const proj = this.ins.From(this.pathFor(c.relativeClonePath));
    return '- ' + proj ? proj?.genericName : c.relativeClonePath;
  })
  .join('\n')}

  `
    );

    // linked projects detected (${this.detectedLinkedProjects?.length || 0}):
    // ${(this.detectedLinkedProjects || []).map(c => '- ' + c.relativeClonePath).join('\n')}
    //#endregion
  }
  //#endregion
}
