import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as iam from 'aws-cdk-lib/aws-iam';

export class SiwbEcsStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const repo = ecr.Repository.fromRepositoryName(this, 'siwb-ecr', 'siwb');

    const imageTag = new cdk.CfnParameter(this, 'imageTag', {
      type: 'String',
      description: 'Target tag',
    });

    const executionRole = new iam.Role(this, 'executionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'service-role/AmazonECSTaskExecutionRolePolicy'
        ),
      ],
    });
    repo.grantPull(executionRole);

    const infrastructureRole = new iam.Role(this, 'infrastructureRole', {
      assumedBy: new iam.ServicePrincipal('ecs.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'service-role/AmazonECSInfrastructureRoleforExpressGatewayServices'
        ),
      ],
    });

    const taskRole = new iam.Role(this, 'taskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
    });

    const cfnResource = new ecs.CfnExpressGatewayService(this, 'siwb-express-gateway', {
      executionRoleArn: executionRole.roleArn,
      infrastructureRoleArn: infrastructureRole.roleArn,
      taskRoleArn: taskRole.roleArn,
      memory: '512',
      cpu: '256',
      primaryContainer: {
        image: `${repo.repositoryUri}:${imageTag.valueAsString}`,
        containerPort: 8888,
      },
      scalingTarget: {
        autoScalingMetric: 'REQUEST_COUNT_PER_TARGET',
        autoScalingTargetValue: 20,
        minTaskCount: 0,
        maxTaskCount: 3,
      },
    });

    cfnResource.addResourceDependency(executionRole.node.defaultChild as iam.CfnRole);
    cfnResource.addResourceDependency(taskRole.node.defaultChild as iam.CfnRole);

    new cdk.CfnOutput(this, 'output-siwb-ecs-url', {
      value: cfnResource.getAtt('Endpoint').toString(),
    });
  }
}
